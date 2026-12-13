// Roster-only daily provider sends; initial info@ email always precedes this module's sends.
const { randomBytes } = require('node:crypto');
const B = require('./morningBrief');
const { loadProviderRosterReport, assertProviderRecipient } = require('./providerRoster');
const { createProviderSender } = require('../gmail/infoSender');
const { claimDelivery, finishDelivery } = require('./briefDelivery');
function providerInputs(inputs, identity, provider, nowMs) {
  const selected = B.selectBriefItems({ ...inputs, nowMs });
  const own = (r) => r.patientId && identity.chartPcps.get(String(r.patientId)) === provider.physicianId;
  const group = Object.values(inputs.refills && inputs.refills.providers || {}).find((g) => g.providerId === provider.physicianId);
  const fresh = inputs.refills && Number.isFinite(inputs.refills.generatedAtMs) && nowMs - inputs.refills.generatedAtMs <= 60 * 60000;
  const items = fresh && group ? (group.items || []).filter((i) => !i.pcpLookupError && /^[0-9]{6,20}$/.test(String(i.chartId || '')) && ['prescriber', 'chart_pcp'].includes(i.assignedBy)) : [];
  const calls = selected.missed.filter(own); const texts = selected.txt.filter(own); const voicemails = selected.vms.filter(own);
  const refills = fresh ? { generatedAtMs: inputs.refills.generatedAtMs, providers: {} } : null;
  if (items.length) refills.providers[provider.physicianId] = { providerId: provider.physicianId, name: provider.name, items,
    counts: { pending: items.length, controlled: items.filter((i) => i.controlled).length, duplicate: items.filter((i) => i.duplicate).length } };
  const sourceUnavailable = (inputs.sourceUnavailable || []).filter((x) => ['Calls', 'Texts', 'Voicemails', 'Refill list'].includes(x));
  if (!fresh && !sourceUnavailable.includes('Refill list')) sourceUnavailable.push('Refill list');
  return { window: inputs.window, refills, calls, texts, voicemails, mail: [], sourceUnavailable,
    itemCount: items.length + calls.length + texts.length + voicemails.length };
}
function existingResult(provider, state, itemCount) {
  if (state.status === 'sent' && !state.failureCode) return { staffId: provider.staffId, name: provider.name, status: 'already_claimed', itemCount };
  const known = ['PROVIDER_SEND_UNKNOWN', 'PROVIDER_SEND_FAILED', 'PROVIDER_CONFIRMATION_FAILED'];
  return { staffId: provider.staffId, name: provider.name, status: 'failed', reason: known.includes(state.failureCode) ? state.failureCode : 'PROVIDER_DELIVERY_PENDING', itemCount };
}
async function sendProvider({ db, FieldValue, writeBrief, sender, provider, inputs, identity, nowMs }) {
  const own = providerInputs(inputs, identity, provider, nowMs);
  if (!own.itemCount && !own.sourceUnavailable.length) return { staffId: provider.staffId, name: provider.name, status: 'empty', itemCount: 0 };
  const day = B.etDateKey(nowMs);
  const claim = db.doc(`ops_sync_state/morningBrief_provider_${provider.staffId}_${day}`);
  const previous = await claim.get();
  if (previous.exists) return existingResult(provider, previous.data(), own.itemCount);
  const runKey = `provider_${provider.staffId}_${day}_${randomBytes(16).toString('base64url')}`;
  const brief = B.composeBrief({ ...own, nowMs, names: identity.names, showRefillMembers: true, audience: 'provider' });
  const briefId = await writeBrief(db, FieldValue, { routine: 'morningBrief', runKey, title: brief.title, body: brief.body, patientIds: brief.patientIds });
  const context = { db, FieldValue, claim, briefId, recipientStaffId: provider.staffId, itemCount: own.itemCount };
  const claimed = await claimDelivery({ ...context, nowMs });
  if (!claimed.taken) return existingResult(provider, claimed.state, own.itemCount);
  try { await sender.send({ to: [provider.email], staffId: provider.staffId, subject: `[Provider] ${brief.title}`, text: brief.body }); }
  catch (e) {
    const reason = e && e.reason === 'GMAIL_SEND_TIMEOUT' ? 'PROVIDER_SEND_UNKNOWN' : 'PROVIDER_SEND_FAILED';
    await finishDelivery({ ...context, status: 'failed', failureCode: reason }).catch(() => {});
    return { staffId: provider.staffId, name: provider.name, status: 'failed', reason, itemCount: own.itemCount };
  }
  try {
    await finishDelivery({ ...context, status: 'sent' });
    return { staffId: provider.staffId, name: provider.name, status: 'sent', itemCount: own.itemCount };
  } catch (_) {
    await finishDelivery({ ...context, status: 'failed', failureCode: 'PROVIDER_CONFIRMATION_FAILED' }).catch(() => {});
    return { staffId: provider.staffId, name: provider.name, status: 'failed', reason: 'PROVIDER_CONFIRMATION_FAILED', itemCount: own.itemCount };
  }
}
async function prepareProviderBriefs({ inputs, identity, nowMs, getRoster = loadProviderRosterReport }) {
  try {
    const raw = await getRoster();
    const report = Array.isArray(raw) ? { roster: raw, excluded: [] } : raw;
    if (!report || !Array.isArray(report.roster)) throw new Error('PROVIDER_ROSTER_UNAVAILABLE');
    const results = report.roster.map((p) => { const own = providerInputs(inputs, identity, p, nowMs); return { staffId: p.staffId, name: p.name,
      status: !own.itemCount && !own.sourceUnavailable.length ? 'empty' : 'pending', itemCount: own.itemCount }; });
    return { roster: report.roster, excluded: report.excluded || [], results };
  } catch (_) { return { rosterFailed: true, roster: [], excluded: [], results: [] }; }
}
async function runProviderBriefs({ db, FieldValue, writeBrief, inputs, identity, nowMs = Date.now(), env = process.env,
  getRoster, sender, plan }) {
  const counts = { sent: 0, empty: 0, already_claimed: 0, failed: 0 };
  if (env.MORNING_BRIEF_ENABLED !== 'true' || env.PROVIDER_BRIEFS_ENABLED !== 'true') return { off: true, results: [], counts };
  plan = plan || await prepareProviderBriefs({ inputs, identity, nowMs, getRoster });
  if (plan.rosterFailed) return { rosterFailed: true, results: [], counts: { ...counts, failed: 1 } };
  const roster = plan.roster;
  const transport = sender || createProviderSender({ getRoster: async () => roster, env });
  const results = [];
  for (let offset = 0; offset < roster.length; offset += 4) {
    const batch = await Promise.all(roster.slice(offset, offset + 4).map(async (provider) => {
      try { assertProviderRecipient([provider.email], provider.staffId, roster); return await sendProvider({ db, FieldValue, writeBrief, sender: transport, provider, inputs, identity, nowMs }); }
      catch (_) { return { staffId: /^[0-9]{1,20}$/.test(String(provider.staffId)) ? provider.staffId : 'unknown', name: provider.name, status: 'failed', reason: 'PROVIDER_BRIEF_FAILED', itemCount: 0 }; }
    }));
    for (const result of batch) { results.push(result); counts[result.status] += 1; }
  }
  return { results, counts, excluded: plan.excluded };
}
function formatProviderSummary(summary) {
  if (summary.rosterFailed) return 'PROVIDER BRIEFS\n- Provider roster unavailable; no provider emails sent.';
  const labels = { pending: 'pending delivery', sent: 'sent', empty: 'skipped: nothing to report', already_claimed: 'skipped: already claimed today', failed: 'FAILED' };
  const clean = (s) => String(s || 'Name unavailable').replace(/[\r\n\t]+/g, ' ').slice(0, 160);
  const rows = (summary.results || []).map((r) => `- ${clean(r.name)}: ${labels[r.status]}${r.reason ? ` (${r.reason})` : ''}.`);
  for (const r of summary.excluded || []) rows.push(`- ${clean(r.name)}: excluded (${r.reason}).`);
  if (!rows.length) rows.push('- No eligible active providers with unique practice addresses.');
  // Bounded with an explicit overflow warning; names never enter logs or audit records.
  let text = 'PROVIDER BRIEFS'; let included = 0;
  for (const row of rows) { if (text.length + row.length + 1 > 2500) break; text += '\n' + row; included += 1; }
  if (included < rows.length) text += `\n+${rows.length - included} more provider results (section limit).`;
  return text;
}
async function sendProviderSummary({ db, FieldValue, writeBrief, sender, summary, day, nowMs }) {
  // Delivery cannot be known before provider sends. A separate immutable, once/day status
  // email to info@ supplies actual results without postponing or rewriting the full brief.
  const claim = db.doc(`ops_sync_state/morningBrief_status_${day}`);
  if ((await claim.get()).exists) return;
  const body = formatProviderSummary(summary);
  const runKey = `status_${day}_${randomBytes(12).toString('hex')}`;
  const briefId = await writeBrief(db, FieldValue, { routine: 'morningBrief', runKey, title: 'Provider delivery status', body, patientIds: [] });
  const context = { db, FieldValue, claim, briefId, itemCount: summary.results.length };
  let taken = false;
  try {
    taken = (await claimDelivery({ ...context, nowMs })).taken;
    if (!taken) return;
    await sender.send({ to: ['info@primecarevip.com'], subject: `[Trial] Provider delivery status, ${day}`, text: body });
    await finishDelivery({ ...context, status: 'sent' });
  } catch (_) {
    if (taken) await finishDelivery({ ...context, status: 'failed', failureCode: 'PROVIDER_SUMMARY_FAILED' }).catch(() => {});
    throw Object.assign(new Error('PROVIDER_SUMMARY_FAILED'), { reason: 'PROVIDER_SUMMARY_FAILED' });
  }
}
module.exports = { providerInputs, prepareProviderBriefs, runProviderBriefs, formatProviderSummary, sendProviderSummary };
