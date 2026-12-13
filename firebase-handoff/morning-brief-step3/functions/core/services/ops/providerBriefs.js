// #656 step 3 — Provider-only daily briefs. Elation reads only; Gmail remains separately gated.
// Select outstanding communications globally first, then partition by the chart's PCP.
// Unmatched communications and all PCP-error refills stay with info@.
const { randomBytes } = require('node:crypto');
const B = require('./morningBrief');
const { loadProviderRoster, assertProviderRecipient } = require('./providerRoster');
const { createProviderSender } = require('../gmail/infoSender');

function providerInputs(inputs, identity, provider, nowMs) {
  const selected = B.selectBriefItems({ ...inputs, nowMs });
  const own = (r) => r.patientId && identity.chartPcps.get(String(r.patientId)) === provider.physicianId;
  const group = Object.values(inputs.refills && inputs.refills.providers || {}).find((g) => g.providerId === provider.physicianId);
  const items = group ? (group.items || []).filter((i) => !i.pcpLookupError && /^[0-9]{6,20}$/.test(String(i.chartId || '')) && ['prescriber', 'chart_pcp'].includes(i.assignedBy)) : [];
  const calls = selected.missed.filter(own); const texts = selected.txt.filter(own);
  const voicemails = selected.vms.filter(own); const mail = selected.unanswered.filter(own);
  const refills = { generatedAtMs: inputs.refills && inputs.refills.generatedAtMs || nowMs, providers: {} };
  if (items.length) refills.providers[provider.physicianId] = { providerId: provider.physicianId, name: provider.name, items,
    counts: { pending: items.length, controlled: items.filter((i) => i.controlled).length, duplicate: items.filter((i) => i.duplicate).length } };
  return { window: inputs.window, refills, calls, texts, voicemails, mail, itemCount: items.length + calls.length + texts.length + voicemails.length + mail.length };
}

function existingResult(provider, state, itemCount) {
  if (state.status === 'sent' && !state.failureCode) return { staffId: provider.staffId, status: 'already_claimed', itemCount };
  const known = ['PROVIDER_SEND_UNKNOWN', 'PROVIDER_SEND_FAILED', 'PROVIDER_CONFIRMATION_FAILED'];
  return { staffId: provider.staffId, status: 'failed', reason: known.includes(state.failureCode) ? state.failureCode : 'PROVIDER_DELIVERY_PENDING', itemCount };
}

async function sendProvider({ db, FieldValue, writeBrief, sender, provider, inputs, identity, nowMs }) {
  const own = providerInputs(inputs, identity, provider, nowMs);
  if (!own.itemCount) return { staffId: provider.staffId, status: 'empty', itemCount: 0 };
  const day = B.etDateKey(nowMs);
  const claim = db.doc(`ops_sync_state/morningBrief_provider_${provider.staffId}_${day}`);
  const previous = await claim.get();
  if (previous.exists) return existingResult(provider, previous.data(), own.itemCount);
  // A unique attempt key keeps the winner's saved email immutable if another invocation races.
  const runKey = `provider_${provider.staffId}_${day}_${randomBytes(16).toString('base64url')}`;
  const brief = B.composeBrief({ ...own, nowMs, names: identity.names, showRefillMembers: true, audience: 'provider' });
  const briefId = await writeBrief(db, FieldValue, { routine: 'morningBrief', runKey, title: brief.title, body: brief.body, patientIds: brief.patientIds });
  const audit = db.doc(`ops_audit_log/morningBrief_provider_${provider.staffId}_${day}`);
  // Atomic claim + content-free audit: audit persistence must succeed before any send.
  const claimed = await db.runTransaction(async (tx) => {
    const current = await tx.get(claim);
    if (current.exists) return { taken: false, state: current.data() };
    tx.create(claim, { status: 'sending', claimedAtMs: nowMs, briefId });
    tx.create(audit, { uid: 'system:morningBrief', role: 'system', action: 'provider_brief_send', collection: 'ops_briefs', docIds: [briefId],
      recipientStaffId: provider.staffId, briefId, itemCount: own.itemCount, status: 'pending', at: FieldValue.serverTimestamp(), atMs: nowMs });
    return { taken: true };
  });
  if (!claimed.taken) return existingResult(provider, claimed.state, own.itemCount);
  try {
    await sender.send({ to: [provider.email], staffId: provider.staffId, subject: `[Provider] ${brief.title}`, text: brief.body });
  } catch (e) {
    const reason = e && e.reason === 'GMAIL_SEND_TIMEOUT' ? 'PROVIDER_SEND_UNKNOWN' : 'PROVIDER_SEND_FAILED';
    // Keep the daily claim on failure/uncertainty: no automatic replay can duplicate an accepted email.
    await Promise.all([claim.set({ status: 'failed', failureCode: reason }, { merge: true }), audit.set({ status: 'failed', failureCode: reason }, { merge: true })]).catch(() => {});
    return { staffId: provider.staffId, status: 'failed', reason, itemCount: own.itemCount };
  }
  try {
    await Promise.all([claim.set({ status: 'sent', sentAtMs: Date.now() }, { merge: true }), audit.set({ status: 'sent', sentAtMs: Date.now() }, { merge: true })]);
    return { staffId: provider.staffId, status: 'sent', itemCount: own.itemCount };
  } catch (_) {
    await claim.set({ failureCode: 'PROVIDER_CONFIRMATION_FAILED' }, { merge: true }).catch(() => {});
    return { staffId: provider.staffId, status: 'failed', reason: 'PROVIDER_CONFIRMATION_FAILED', itemCount: own.itemCount };
  }
}

async function runProviderBriefs({ db, FieldValue, writeBrief, inputs, identity, nowMs = Date.now(), env = process.env,
  getRoster = loadProviderRoster, sender }) {
  const counts = { sent: 0, empty: 0, already_claimed: 0, failed: 0 };
  if (env.PROVIDER_BRIEFS_ENABLED !== 'true') return { off: true, results: [], counts };
  let roster;
  try { roster = await getRoster(); } catch (_) { return { rosterFailed: true, results: [], counts: { ...counts, failed: 1 } }; }
  // Sender validates against this server-read run snapshot; caller cannot supply an address allowlist.
  const transport = sender || createProviderSender({ getRoster: async () => roster, env });
  const results = [];
  // Bound parallelism so one slow provider cannot postpone all the others to the job deadline.
  for (let offset = 0; offset < roster.length; offset += 4) {
    const batch = await Promise.all(roster.slice(offset, offset + 4).map(async (provider) => {
      try {
        assertProviderRecipient([provider.email], provider.staffId, roster);
        return await sendProvider({ db, FieldValue, writeBrief, sender: transport, provider, inputs, identity, nowMs });
      } catch (_) { return { staffId: /^[0-9]{1,20}$/.test(String(provider.staffId)) ? provider.staffId : 'unknown', status: 'failed', reason: 'PROVIDER_BRIEF_FAILED', itemCount: 0 }; }
    }));
    for (const result of batch) { results.push(result); counts[result.status] += 1; }
  }
  return { results, counts };
}
function formatProviderSummary(summary) {
  if (summary.rosterFailed) return 'PROVIDER BRIEFS\n- Provider roster unavailable; no provider emails sent.';
  const labels = { sent: 'sent', empty: 'skipped: nothing to report', already_claimed: 'skipped: already claimed today', failed: 'FAILED' };
  const rows = summary.results.slice(0, 20).map((r) => `- Provider staff ${r.staffId}: ${labels[r.status]}${r.reason ? ` (${r.reason})` : ''}.`);
  if (summary.results.length > 20) rows.push(`+${summary.results.length - 20} more provider results.`);
  if (!rows.length) rows.push('- No eligible active providers with unique practice addresses.');
  return 'PROVIDER BRIEFS\n' + rows.join('\n');
}
module.exports = { providerInputs, runProviderBriefs, formatProviderSummary };
