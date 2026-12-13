// functions/core/services/ops/morningBrief.js
// #656 step 2 — Daily 5:00 AM ET morning brief (Lainey), built from ops records already in
// Firestore: the Elation refill queue (every 20 min), RingCentral calls/texts/voicemail and
// info@ mail (every 5 min). Chart names are resolved server-side by chart ID using Elation GET.
// The brief is saved to ops_briefs and, during the trial, emailed ONLY to info@ via the
// hard-restricted infoSender. Lainey approved full chart names for staff identification;
// no subjects/medications in the body and no member details in logs, health or backstop.

const { randomBytes } = require('node:crypto');
const { claimDelivery, finishDelivery } = require('./briefDelivery');
const TZ = 'America/New_York';
const HOUR = 60 * 60 * 1000;
const SECTION_LINES = 15;
// Six bounded sections plus fixed headings/footer stay under opsRecords MAX_TEXT (20,000).
const SECTION_CHARACTERS = 2500;

function etParts(ms) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short' });
  const o = {}; for (const p of f.formatToParts(new Date(ms))) o[p.type] = p.value;
  return o;
}
function etOffsetMs(ms) {
  const p = etParts(ms);
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000;
}
/** UTC ms for a wall-clock time in ET on the ET date of `ms`, shifted by dayDelta. */
function etWallMs(ms, hour, minute = 0, dayDelta = 0) {
  const p = etParts(ms);
  const guess = Date.UTC(+p.year, +p.month - 1, +p.day + dayDelta, hour, minute);
  let result = guess - etOffsetMs(guess);
  result = guess - etOffsetMs(result);
  return result;
}
function etDateKey(ms) { const p = etParts(ms); return `${p.year}-${p.month}-${p.day}`; }
function etTime(ms) { const p = etParts(ms); const h = +p.hour; return `${h % 12 || 12}:${p.minute} ${h < 12 ? 'AM' : 'PM'}`; }
function etDayLabel(ms) { return new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(ms)); }

/** Observed US federal holidays, including adjacent-year New Year's observance. */
function federalHolidayDates(year) {
  const dates = new Set();
  const key = (d) => d.toISOString().slice(0, 10);
  const observed = (y, month, day) => {
    const d = new Date(Date.UTC(y, month - 1, day));
    if (d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() - 1);
    else if (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);
    dates.add(key(d));
  };
  const nth = (y, month, weekday, n) => {
    const d = new Date(Date.UTC(y, month - 1, 1));
    d.setUTCDate(1 + (weekday - d.getUTCDay() + 7) % 7 + (n - 1) * 7);
    dates.add(key(d));
  };
  for (const y of [year - 1, year, year + 1]) {
    for (const [m, d] of [[1, 1], [6, 19], [7, 4], [11, 11], [12, 25]]) observed(y, m, d);
    for (const [m, w, n] of [[1, 1, 3], [2, 1, 3], [9, 1, 1], [10, 1, 2], [11, 4, 4]]) nth(y, m, w, n);
    const memorial = new Date(Date.UTC(y, 5, 0));
    memorial.setUTCDate(memorial.getUTCDate() - (memorial.getUTCDay() + 6) % 7);
    dates.add(key(memorial));
  }
  return [...dates];
}
/** Explicit holiday date keys supplied by the selected calendar; never skip daily runs. */
function isBusinessDay(ms, holidayDates) {
  const p = etParts(ms);
  return p.weekday !== 'Sat' && p.weekday !== 'Sun' && !holidayDates.includes(etDateKey(ms));
}
function overnightWindow(nowMs, eodMs, holidayDates = federalHolidayDates(+etParts(nowMs).year)) {
  const yesterday = etWallMs(nowMs, 17, 0, -1);
  const monday = etParts(nowMs).weekday === 'Mon';
  const postHoliday = holidayDates.includes(etDateKey(yesterday)) && !['Sat', 'Sun'].includes(etParts(yesterday).weekday);
  let fallback = yesterday;
  if (monday || postHoliday) {
    let days = -1;
    while (!isBusinessDay(fallback, holidayDates)) {
      days -= 1;
      fallback = etWallMs(nowMs, 17, 0, days);
    }
  }
  const extended = monday || postHoliday;
  const eligible = Number.isFinite(eodMs) && eodMs < nowMs &&
    (extended ? eodMs > fallback : nowMs - eodMs <= 36 * HOUR);
  return { startMs: eligible ? eodMs : fallback, endMs: nowMs, fromEod: !!eligible,
    recap: monday ? 'Weekend recap' : postHoliday ? 'Holiday recap' : 'Overnight window' };
}

const ms = (iso) => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? t : null; };
const tail4 = (p) => (p ? `…${String(p).replace(/\D/g, '').slice(-4)}` : 'unknown number');
const cleanName = (s) => String(s || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 160);
const member = (id, names) => `${names.get(String(id)) || 'Name unavailable'} (chart ${id})`;
const who = (r, names) => (r.patientId ? member(r.patientId, names) : `caller ${tail4(r.externalPhone)}`);

/** Inbound items with no outbound call/text to the same number after them. */
function unreturned(inbound, outbound) {
  const lastOut = new Map();
  for (const o of outbound) if (o.externalPhone) lastOut.set(o.externalPhone, Math.max(lastOut.get(o.externalPhone) || 0, o.t));
  return inbound.filter((i) => !(i.externalPhone && (lastOut.get(i.externalPhone) || 0) > i.t));
}

/** One shared selection rule, evaluated before partitioning by chart PCP. */
function selectBriefItems({ nowMs, window, calls = [], texts = [], voicemails = [], mail = [] }) {
  const inWin = (t) => t != null && t >= window.startMs && t <= window.endMs;
  const C = calls.map((c) => ({ ...c, t: ms(c.startTime) })).filter((c) => c.t != null);
  const T = texts.map((x) => ({ ...x, t: ms(x.creationTime) })).filter((x) => x.t != null);
  const V = voicemails.map((x) => ({ ...x, t: ms(x.creationTime) })).filter((x) => x.t != null);
  const outbound = [...C.filter((c) => c.direction === 'Outbound' || (c.direction === 'Inbound' && !c.missed)), ...T.filter((x) => x.direction === 'Outbound')];
  const M = mail.map((m) => ({ ...m, t: ms(m.internalDate) })).filter((m) => m.t != null);
  const lastOutByThread = new Map();
  for (const m of M) if (m.direction === 'outbound' && m.threadId) lastOutByThread.set(m.threadId, Math.max(lastOutByThread.get(m.threadId) || 0, m.t));
  return {
    missed: unreturned(C.filter((c) => c.missed && !c.voicemail && inWin(c.t)), outbound),
    vms: unreturned(V.filter((v) => v.direction === 'Inbound' && inWin(v.t)), outbound),
    txt: unreturned(T.filter((x) => x.direction === 'Inbound' && inWin(x.t)), outbound),
    unanswered: M.filter((m) => m.direction === 'inbound' && m.t >= nowMs - 7 * 24 * HOUR && !/end of day report/i.test(m.subject || ''))
      .filter((m) => !(m.threadId && (lastOutByThread.get(m.threadId) || 0) > m.t)),
  };
}

function composeBrief({ nowMs, window, refills, calls = [], texts = [], voicemails = [], mail = [], names = new Map(), lookupErrors = 0, sourceTruncation = [], sourceUnavailable = [], showRefillMembers = false, audience = 'info' }) {
  const lines = []; const patientIds = new Set(); const unverified = [];
  const limited = (arr, render) => {
    const limit = window.recap === 'Overnight window' ? SECTION_LINES : 50;
    let rendered = 0; let characters = 0;
    for (const row of arr.slice(0, limit)) {
      const before = lines.length; const idsBefore = new Set(patientIds);
      render(row);
      const added = lines.slice(before).join('\n').length + 1;
      if (characters + added > SECTION_CHARACTERS) {
        lines.length = before;
        patientIds.clear(); for (const id of idsBefore) patientIds.add(id);
        break;
      }
      characters += added; rendered += 1;
    }
    if (arr.length > rendered) lines.push(`  +${arr.length - rendered} more (section limit)`);
  };

  const selected = selectBriefItems({ window, nowMs, calls, texts, voicemails, mail });

  lines.push(`Morning brief, ${etDayLabel(nowMs)} (built ${etTime(nowMs)} ET)`);
  lines.push(`${window.recap}: ${etParts(window.startMs).weekday} ${etTime(window.startMs)} to ${etParts(window.endMs).weekday} ${etTime(window.endMs)} ET${window.fromEod ? ' (from the End of Day Report)' : ' (from 5 PM)'}`);
  lines.push('');

  // Refill queue
  lines.push('PENDING REFILLS');
  if (!refills || !Number.isFinite(refills.generatedAtMs) || nowMs - refills.generatedAtMs > 60 * 60000 || sourceUnavailable.includes('Refill list')) { lines.push('- Refill list unavailable, check Elation'); unverified.push('refill list'); }
  else {
    const age = Math.round((nowMs - (refills.generatedAtMs || 0)) / 60000);
    if (age > 60) { lines.push(`- Refill list is ${age} minutes old; Elation scan may be failing.`); unverified.push('refill freshness'); }
    const groups = Object.values(refills.providers || {});
    const fix = groups.find((g) => g.providerId === 'unassigned');
    if (fix && fix.items.length) {
      lines.push(`- Needs PCP fix (${fix.items.length}): chart has no active PCP or couldn't be read.`);
      limited(fix.items, (i) => { lines.push(`  - ${member(i.chartId, names)}: ${['CHART_LOOKUP_FAILED', 'PCP_MISSING', 'PCP_NOT_ACTIVE'].includes(i.pcpLookupError) ? i.pcpLookupError : 'PCP_LOOKUP_ERROR'}`); if (i.chartId) patientIds.add(String(i.chartId)); });
    }
    limited(groups.filter((x) => x.providerId !== 'unassigned').sort((a, b) => b.counts.pending - a.counts.pending), (g) => {
      const c = g.counts; lines.push(`- ${cleanName(g.name)}: ${Number(c.pending) || 0} pending (${Number(c.controlled) || 0} controlled, ${Number(c.duplicate) || 0} duplicate)`);
    });
    if (showRefillMembers) limited(groups.flatMap((g) => g.items || []), (i) => { lines.push(`  - ${member(i.chartId, names)}`); if (i.chartId) patientIds.add(String(i.chartId)); });
    if (!groups.length) lines.push('- No unsigned drafts.');
  }
  lines.push('');

  // Overnight
  const { missed, vms, txt, unanswered } = selected;
  lines.push('NEW OVERNIGHT, NOT YET RETURNED');
  const sect = (label, arr) => {
    if (!arr.length) return;
    lines.push(`${label} (${arr.length}):`);
    limited(arr.sort((a, b) => a.t - b.t), (r) => { lines.push(`  - ${etTime(r.t)} ${who(r, names)}`); if (r.patientId) patientIds.add(String(r.patientId)); });
  };
  sect('Voicemails', vms); sect('Missed calls', missed); sect('Texts', txt);
  for (const label of ['Calls', 'Texts', 'Voicemails']) if (sourceUnavailable.includes(label)) lines.push(`- ${label} unavailable, check RingCentral`);
  if (!missed.length && !vms.length && !txt.length && !sourceUnavailable.some((x) => ['Calls', 'Texts', 'Voicemails'].includes(x))) lines.push('- Nothing outstanding.');
  lines.push('');

  // info@ mail
  if (audience === 'provider') {
    lines.push('Unreplied emails are listed in the info@ brief only.');
  } else {
  lines.push('INFO@ EMAIL WITH NO REPLY (last 7 days)');
  if (sourceUnavailable.includes('Email')) lines.push('- Email unavailable, check Gmail');
  else if (!unanswered.length) lines.push('- None.');
  limited(unanswered.sort((a, b) => a.t - b.t), (m) => {
    // Never infer identity from an email. Only an existing chart-ID link can resolve a name.
    const display = cleanName(String(m.from || '').replace(/<[^>]*>/g, '').replace(/^["']|["']$/g, ''));
    const sender = display && !/^[^\s@]+@[^\s@]+$/.test(display) ? display : 'unknown sender';
    lines.push(`- ${etDayLabel(m.t)}: ${sender}${(m.viaGroups || []).includes('care@primecarevip.com') ? ' (via care@)' : ''}`);
  });
  }
  lines.push('');

  lines.push('Not checked yet: Elation faxes, appointments and notes, Lainey\'s own inbox, text replies sent only in Beetexting, Elation\'s Rx Requests queue.');
  if (lookupErrors) lines.push(`Chart names unavailable for ${lookupErrors} chart(s).`);
  for (const { section, more } of sourceTruncation) lines.push(`${section}: +${more} more not loaded (source limit); review source records.`);
  if (unverified.length) lines.push(`Unverified: ${unverified.join(', ')}.`);
  lines.push(audience === 'provider' ? 'Prime Care OS provider brief, sent from info@.' : 'Trial copy from Prime Care OS, sent only to info@. Compare with Grok\'s brief.');
  return { title: `Morning brief, ${etDayLabel(nowMs)}`, body: lines.join('\n'), patientIds: [...patientIds].filter((x) => /^[0-9]{6,20}$/.test(x)) };
}

/** Read inputs from Firestore (server-side admin SDK). */
async function loadInputs(db, nowMs, holidayDates = federalHolidayDates(+etParts(nowMs).year)) {
  const sinceIso = new Date(nowMs - 7 * 24 * HOUR).toISOString();
  // Read EOD mail first so the communication query covers the whole recap, not just 48 h.
  const sourceUnavailable = [];
  const read = async (label, fn, fallback) => { try { return await fn(); } catch (_) { sourceUnavailable.push(label); return fallback; } };
  const rows = (snap) => snap.docs.map((d) => d.data());
  const M = await read('Email', async () => rows(await db.collection('ops_mail').where('internalDate', '>=', sinceIso).get()), []);
  const eod = M.filter((m) => /end of day report/i.test(m.subject || '')).map((m) => ms(m.internalDate)).filter(Boolean).sort((a, b) => b - a)[0] || null;
  const window = overnightWindow(nowMs, eod, holidayDates);
  const since = new Date(window.startMs).toISOString();
  const [refills, calls, texts, voicemails, rcHealth, mailHealth] = await Promise.all([
    read('Refill list', async () => { const rf = await db.doc('ops_elation_queues/refills').get(); return rf.exists ? rf.data() : null; }, null),
    read('Calls', async () => rows(await db.collection('ops_calls').where('startTime', '>=', since).get()), []),
    read('Texts', async () => rows(await db.collection('ops_texts').where('creationTime', '>=', since).get()), []),
    read('Voicemails', async () => rows(await db.collection('ops_voicemails').where('creationTime', '>=', since).get()), []),
    read('RingCentral health', () => db.doc('ops_health/ringcentralSync').get(), null),
    read('Email health', () => db.doc('ops_health/mailSync').get(), null),
  ]);
  const fresh = (snap) => snap && snap.exists && Number.isFinite(snap.data().lastSuccessAtMs) && nowMs - snap.data().lastSuccessAtMs <= 20 * 60000;
  if (!fresh(rcHealth)) sourceUnavailable.push('Calls', 'Texts', 'Voicemails');
  if (!fresh(mailHealth)) sourceUnavailable.push('Email');
  if (!refills || !Number.isFinite(refills.generatedAtMs) || nowMs - refills.generatedAtMs > 60 * 60000) sourceUnavailable.push('Refill list');
  return { refills, calls, texts, voicemails, mail: M, eodMs: eod, window, sourceUnavailable: [...new Set(sourceUnavailable)] };

}

/** Resolve full names by chart ID once per run, no email matching and no diagnostic content. */
async function loadChartNames(inputs, getChart, includeRefills = false, { deadlineMs = 120_000, concurrency = 5 } = {}) {
  // Emails are never chart-linked; only explicit chart IDs on clinical records qualify.
  const ids = new Set([...inputs.calls, ...inputs.texts, ...inputs.voicemails].map((r) => r.patientId).filter(Boolean).map(String));
  for (const g of Object.values(inputs.refills && inputs.refills.providers || {})) {
    if (includeRefills || g.providerId === 'unassigned') for (const i of g.items || []) if (i.chartId) ids.add(String(i.chartId));
  }
  const names = new Map(); const chartPcps = new Map(); const queue = [...ids];
  let cursor = 0; let closed = false; let timer;
  const worker = async () => {
    while (!closed && cursor < queue.length) {
      const id = queue[cursor++];
      if (!/^[0-9]{6,20}$/.test(id)) continue;
      try {
        const chart = await getChart(`/patients/${encodeURIComponent(id)}/`);
        if (closed) return;
        if (!chart || String(chart.id) !== id) continue;
        const pcp = String(chart.primary_physician || '');
        if (/^[0-9]{1,20}$/.test(pcp)) chartPcps.set(id, pcp);
        const name = cleanName(`${chart.first_name || ''} ${chart.last_name || ''}`);
        if (name) names.set(id, name);
      } catch (_) { /* unavailable names remain visible by chart ID */ }
    }
  };
  try {
    await Promise.race([
      Promise.all(Array.from({ length: Math.min(5, Math.max(1, concurrency), queue.length) }, worker)),
      new Promise((resolve) => { timer = setTimeout(() => { closed = true; resolve(); }, deadlineMs); }),
    ]);
  } finally { closed = true; clearTimeout(timer); }
  return { names, chartPcps, lookupErrors: queue.filter((id) => !names.has(id)).length };
}

function safeFailure(code) { return Object.assign(new Error(code), { reason: code }); }

/** Build, save, and (once per ET day) email the trial copy to info@ only. */
async function runMorningBrief({ db, FieldValue, sender, writeBrief, getChart = require('../elation/client').elationGet,
  nowMs = Date.now(), holidayDates = federalHolidayDates(+etParts(nowMs).year), env = process.env, sendInfo = true,
  providerSender, getProviderRoster, lookupOptions }) {
  if (!sendInfo || env.MORNING_BRIEF_ENABLED !== 'true') return { emailed: false, reason: 'INFO_BRIEFS_OFF' };
  const day = etDateKey(nowMs);
  const claim = db.doc(`ops_sync_state/morningBrief_sent_${day}`);
  try {
    // Check before building/writing: no same-day rerun can overwrite emailed content.
    const prior = await claim.get();
    if (prior.exists) return { briefId: prior.data().briefId || null, emailed: false, reason: 'ALREADY_SENT_TODAY' };
    const inp = await loadInputs(db, nowMs, holidayDates);
    const providerEnabled = env.PROVIDER_BRIEFS_ENABLED === 'true';
    const identity = await loadChartNames(inp, getChart, providerEnabled, lookupOptions);
    const b = composeBrief({ nowMs, ...inp, ...identity });
    const P = require('./providerBriefs');
    let plan;
    if (providerEnabled) {
      plan = await P.prepareProviderBriefs({ inputs: inp, identity, nowMs, getRoster: getProviderRoster });
      b.body += '\n\n' + P.formatProviderSummary(plan);
      b.body += '\nProvider delivery results follow in a separate info@ status email after sending. This brief will not be overwritten.';
    }
    const runKey = `info_${day}_${randomBytes(12).toString('hex')}`;
    const briefId = await writeBrief(db, FieldValue, { routine: 'morningBrief', runKey, title: b.title, body: b.body, patientIds: b.patientIds });
    let claimed;
    try { claimed = await claimDelivery({ db, FieldValue, claim, briefId, nowMs, itemCount: b.patientIds.length }); }
    catch (_) { throw safeFailure('BRIEF_CLAIM_FAILED'); }
    if (!claimed.taken) return { briefId: claimed.state.briefId || null, emailed: false, reason: 'ALREADY_SENT_TODAY' };
    try { await sender.send({ to: ['info@primecarevip.com'], subject: `[Trial] ${b.title}`, text: b.body }); }
    catch (_) {
      await finishDelivery({ db, FieldValue, claim, briefId, itemCount: b.patientIds.length, status: 'failed', failureCode: 'BRIEF_SEND_FAILED' }).catch(() => {});
      // Keep uncertain/failed claims: timeout does not prove Gmail refused the email.
      throw safeFailure('BRIEF_SEND_FAILED');
    }
    try { await finishDelivery({ db, FieldValue, claim, briefId, itemCount: b.patientIds.length, status: 'sent' }); }
    catch (_) { throw safeFailure('BRIEF_CONFIRMATION_FAILED'); }
    // No provider may start before info@ was sent AND its sent status persisted.
    let providerSummary;
    if (providerEnabled) {
      providerSummary = await P.runProviderBriefs({ db, FieldValue, writeBrief, inputs: inp, identity, nowMs, env, sender: providerSender, plan });
      await P.sendProviderSummary({ db, FieldValue, writeBrief, sender, summary: providerSummary, day, nowMs });
    }
    return { briefId, emailed: true, lines: b.body.split('\n').length, lookupErrors: identity.lookupErrors,
      ...(providerSummary ? { providerCounts: providerSummary.counts } : {}) };
  } catch (e) {
    throw safeFailure(['BRIEF_CLAIM_FAILED', 'BRIEF_SEND_FAILED', 'BRIEF_CONFIRMATION_FAILED', 'PROVIDER_SUMMARY_FAILED'].includes(e && e.reason) ? e.reason : 'BRIEF_BUILD_FAILED');
  }
}

module.exports = { federalHolidayDates, etWallMs, etDateKey, overnightWindow, unreturned, composeBrief, loadInputs, loadChartNames, selectBriefItems, runMorningBrief };
