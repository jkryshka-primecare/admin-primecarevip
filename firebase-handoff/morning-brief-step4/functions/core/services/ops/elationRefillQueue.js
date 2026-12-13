// functions/core/services/ops/elationRefillQueue.js
// #656 — Morning brief rebuild, step 1: Elation refill queue gathered every 20 minutes.
// No-prescriber / inactive-prescriber drafts go to the chart's PCP (primary_physician on the
// patient record already fetched for labels); a missing PCP is a flagged data error, never a
// hard-coded person.
// Replaces the Grok "Brief sections prep" pending-refill scan. READ-ONLY toward Elation
// (GET only). Writes one server-only snapshot doc, ops_elation_queues/refills, that the
// daily briefs read. Sends nothing. Members are keyed by Elation chart ID only and
// labelled first name + last initial.

const { isActiveProvider } = require('./providerEligibility');
const UNASSIGNED = 'unassigned';
const WAITING_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_PAGES = 1000; // ~100k orders; a full scan is ~27k today

/** Unsigned draft = not a documented med, no signed_date, no deleted_date. */
function isUnsignedDraft(m) {
  return !!m && !m.is_doc_med && !m.signed_date && !m.deleted_date;
}

/** Test charts: first name contains "test" AND last name contains "kieffer". */
function isTestChart(p) {
  const f = String((p && p.first_name) || '').toLowerCase();
  const l = String((p && p.last_name) || '').toLowerCase();
  return f.includes('test') && l.includes('kieffer');
}

function memberLabel(p) {
  const f = String((p && p.first_name) || '').trim();
  const l = String((p && p.last_name) || '').trim();
  if (!f) return 'Member';
  return l ? `${f} ${l[0].toUpperCase()}.` : f;
}

function drugName(m) {
  const med = (m && m.medication) || {};
  return String(med.name || med.display_name || m.display_name || 'Medication').slice(0, 200);
}

/** Active providers keyed by id, excluding the "Prime Care Calendar" pseudo-provider. */
function activeProviders(physicians) {
  const out = new Map();
  for (const p of physicians || []) {
    if (!isActiveProvider(p)) continue;
    const name = `${p.first_name || ''} ${p.last_name || ''}`.trim();
    if (/prime care calendar/i.test(name)) continue;
    out.set(String(p.id), { id: String(p.id), name, email: String(p.email || '').toLowerCase() });
  }
  return out;
}

/**
 * Pure: group unsigned drafts by provider with Grok's flags.
 * patients: Map<chartId, patient>. Returns { providers: {id: {...}}, counts, problems }.
 */
function buildQueue({ meds, physicians, patients, nowMs }) {
  const provs = activeProviders(physicians);
  const problems = [];
  let pcpLookupErrors = 0;

  const drafts = [];
  for (const m of meds || []) {
    if (!isUnsignedDraft(m)) continue;
    const chartId = m.patient != null ? String(m.patient) : null;
    const p = chartId ? patients.get(chartId) : null;
    if (p && isTestChart(p)) continue;
    drafts.push({ m, chartId, p });
  }
  const dupKey = (d) => `${d.chartId}|${drugName(d.m).toLowerCase()}`;
  const seen = new Map();
  for (const d of drafts) seen.set(dupKey(d), (seen.get(dupKey(d)) || 0) + 1);

  const groups = {};
  const ensure = (id, name, email) => (groups[id] ||= { providerId: id, name, email, items: [], counts: { pending: 0, controlled: 0, duplicate: 0 } });
  for (const d of drafts) {
    const pid = d.m.prescribing_physician != null ? String(d.m.prescribing_physician) : null;
    const prov = pid && provs.get(pid);
    let target = null; let assignedBy; let pcpLookupError = null;
    if (prov) { target = prov; assignedBy = 'prescriber'; }
    else {
      assignedBy = 'chart_pcp';
      const pcpId = d.p && d.p.primary_physician != null ? String(d.p.primary_physician) : null;
      if (!d.p) pcpLookupError = 'CHART_LOOKUP_FAILED';
      else if (!pcpId) pcpLookupError = 'PCP_MISSING';
      else if (!provs.get(pcpId)) pcpLookupError = 'PCP_NOT_ACTIVE';
      else target = provs.get(pcpId);
    }
    if (pcpLookupError) pcpLookupErrors += 1;
    const g = target ? ensure(target.id, target.name, target.email) : ensure(UNASSIGNED, 'Needs PCP fix', null);
    const created = Date.parse(d.m.created_date || d.m.start_date || '') || null;
    const waitingDays = created ? Math.floor((nowMs - created) / DAY_MS) : null;
    const item = {
      chartId: d.chartId,
      member: d.p ? memberLabel(d.p) : 'Member',
      drug: drugName(d.m),
      draftedOn: created ? new Date(created).toISOString().slice(0, 10) : null,
      controlled: !!(d.m.medication && d.m.medication.is_controlled),
      duplicate: seen.get(dupKey(d)) > 1,
      doseChange: d.m.order_type === 'DoseChange',
      waitingDays: waitingDays != null && waitingDays > WAITING_DAYS ? waitingDays : null,
      noPrescriber: !prov,
      assignedBy,
      pcpLookupError,
    };
    g.items.push(item);
    g.counts.pending += 1;
    if (item.controlled) g.counts.controlled += 1;
    if (item.duplicate) g.counts.duplicate += 1;
  }
  for (const g of Object.values(groups)) {
    g.items.sort((a, b) => (b.controlled - a.controlled) || String(a.draftedOn).localeCompare(String(b.draftedOn)));
  }
  if (pcpLookupErrors) problems.push('PCP_LOOKUP_ERRORS');
  return { providers: groups, counts: { medsScanned: (meds || []).length, drafts: drafts.length, pcpLookupErrors }, problems };
}

/** Gather from Elation (GET only) and write the snapshot. */
async function syncRefillQueue({ db, FieldValue, elation, nowMs = Date.now() }) {
  const physicians = await elation.getAll('/physicians/', { limit: 100 }, 50);
  const meds = await elation.getAll('/medications/', { limit: 100 }, MAX_PAGES);
  const ids = [...new Set(meds.filter(isUnsignedDraft).map((m) => m.patient).filter((x) => x != null).map(String))];
  const patients = new Map();
  for (const id of ids) {
    try { patients.set(id, await elation.get(`/patients/${encodeURIComponent(id)}/`)); }
    catch (_) { /* label falls back to "Member"; chart ID kept */ }
  }
  const q = buildQueue({ meds, physicians, patients, nowMs });
  await db.doc('ops_elation_queues/refills').set({
    ...q, generatedAtMs: nowMs, generatedAt: FieldValue.serverTimestamp(),
  });
  return { ...q.counts, providers: Object.keys(q.providers).length, problems: q.problems.length };
}

module.exports = { isUnsignedDraft, isTestChart, memberLabel, activeProviders, buildQueue, syncRefillQueue };
