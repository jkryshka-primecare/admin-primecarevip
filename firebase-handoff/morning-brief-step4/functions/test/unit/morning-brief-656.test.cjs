// #656 step 2 — fake data only; no external service calls.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const B = require('../../core/services/ops/morningBrief');
const S = require('../../core/services/gmail/infoSender');
const H = require('../../core/services/ops/opsHealth');
const R = require('../../core/services/ops/opsRecords');
const NOW = Date.parse('2026-12-14T10:00:00Z');
const iso = (h) => new Date(NOW - h * 3600e3).toISOString();
const id = '100000000001';
const chart = async () => ({ id, first_name: 'Jane', last_name: 'Example' });
const FV = { serverTimestamp: () => 'fake-time', increment: (n) => n };

function fakeDb(records = {}) {
  const docs = new Map(); const queries = [];
  const snap = (p) => ({ exists: docs.has(p), data: () => docs.get(p), get: (k) => (docs.get(p) || {})[k] });
  return {
    docs, queries,
    runTransaction: async (fn) => { const writes = []; const result = await fn({ get: (r) => r.get(), create: (r,v) => { if (docs.has(r.path)) throw Object.assign(new Error('exists'), { code: 6 }); writes.push([r.path,v]); }, set: (r,v) => { writes.push([r.path,{ ...docs.get(r.path), ...v }]); } }); for (const [p,v] of writes) docs.set(p,v); return result; },
    doc: (p) => ({ path: p, get: async () => snap(p),
      create: async (d) => { if (docs.has(p)) throw Object.assign(new Error('exists'), { code: 6 }); docs.set(p, d); },
      set: async (d) => docs.set(p, { ...(docs.get(p) || {}), ...d }), delete: async () => docs.delete(p) }),
    collection: (name) => {
      let condition;
      const q = { where: (field, op, value) => { condition = { field, value }; queries.push({ name, field, value }); return q; },
        get: async () => ({ docs: (records[name] || []).filter((r) => !condition || r[condition.field] >= condition.value).map((r) => ({ data: () => r })) }) };
      return q;
    },
  };
}
const writeBrief = async () => 'morningBrief_2026-12-14';
const sender = { send: async () => ({ id: 'fake-gmail-id' }) };
const options = (db, overrides = {}) => ({ db, FieldValue: FV, sender, writeBrief, getChart: chart, nowMs: NOW, env: { MORNING_BRIEF_ENABLED: 'true' }, ...overrides });

function tickHarness({ env = {}, db = fakeDb(), run = B.runMorningBrief, senderImpl = sender } = {}) {
  const logs = []; let reads = 0; let sends = 0;
  const mocked = {
    'firebase-admin': { apps: [], initializeApp: () => { reads += 1; }, firestore: () => { reads += 1; return db; } },
    'firebase-admin/firestore': { FieldValue: FV },
    'firebase-functions/v2/scheduler': { onSchedule: (_, fn) => fn },
    './middleware/logger': { log: (...a) => logs.push(a), logError: (...a) => logs.push(a.map((x) => x instanceof Error ? x.message : x)) },
    './core/services/gmail/infoSender': { createInfoSender: () => ({ send: async (m) => { sends += 1; return senderImpl.send(m); } }) },
    './core/services/ops/morningBrief': { runMorningBrief: run, etDateKey: B.etDateKey },
    './core/services/ops/opsRecords': R,
    './core/services/ops/opsHealth': H,
  };
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../morningBriefTick.js'), 'utf8'), {
    module, process: { env }, Date, Error, require: (p) => { if (!(p in mocked)) throw new Error('Unexpected import'); return mocked[p]; },
  });
  return { tick: module.exports.morningBriefTick, logs, stats: () => ({ reads, sends }) };
}

test('off switch makes no Firestore reads or sends', async () => {
  for (const env of [{}, { MORNING_BRIEF_ENABLED: 'false' }]) {
    const h = tickHarness({ env }); await h.tick();
    assert.deepEqual(h.stats(), { reads: 0, sends: 0 }); assert.deepEqual(h.logs, []);
  }
});

test('Monday recap starts Friday 5 PM; latest later EOD overrides even beyond 36 hours', () => {
  const w = B.overnightWindow(NOW, null);
  assert.equal(new Date(w.startMs).toISOString(), '2026-12-11T22:00:00.000Z');
  assert.equal(w.recap, 'Weekend recap');
  const eod = Date.parse('2026-12-11T23:00:00Z');
  assert.equal(B.overnightWindow(NOW, eod).startMs, eod);
  assert.equal(B.overnightWindow(NOW, w.startMs - 1).fromEod, false);
});

test('post-Thanksgiving recap starts Wednesday; EOD after that overrides', () => {
  const now = Date.parse('2026-11-27T10:00:00Z');
  const w = B.overnightWindow(now, null);
  assert.equal(new Date(w.startMs).toISOString(), '2026-11-25T22:00:00.000Z');
  assert.equal(w.recap, 'Holiday recap');
  const eod = Date.parse('2026-11-26T23:00:00Z');
  assert.equal(B.overnightWindow(now, eod).startMs, eod);
});

test('observed holiday and adjacent-year New Year are included without skipping runs', () => {
  assert.ok(B.federalHolidayDates(2026).includes('2026-07-03'));
  assert.ok(B.federalHolidayDates(2021).includes('2021-12-31'));
  const w = B.overnightWindow(Date.parse('2026-07-06T09:00:00Z'), null);
  assert.equal(new Date(w.startMs).toISOString(), '2026-07-02T21:00:00.000Z');
});

test('other days retain latest EOD within 36 hours or yesterday 5 PM', () => {
  const now = Date.parse('2026-12-15T10:00:00Z');
  const w = B.overnightWindow(now, null);
  assert.equal(new Date(w.startMs).toISOString(), '2026-12-14T22:00:00.000Z');
  assert.equal(B.overnightWindow(now, now - 13 * 3600e3).fromEod, true);
  assert.equal(B.overnightWindow(now, now - 40 * 3600e3).fromEod, false);
});

test('spring and autumn DST recaps preserve ET wall-clock boundaries', () => {
  for (const [now, start, hours] of [
    ['2026-03-09T09:00:00Z', '2026-03-06T22:00:00.000Z', 59],
    ['2026-11-02T10:00:00Z', '2026-10-30T21:00:00.000Z', 61],
  ]) {
    const w = B.overnightWindow(Date.parse(now), null);
    assert.equal(new Date(w.startMs).toISOString(), start);
    assert.equal((w.endMs - w.startMs) / 3600e3, hours);
  }
  assert.equal(new Date(B.etWallMs(Date.parse('2026-03-08T09:00:00Z'), 5)).toISOString(), '2026-03-08T09:00:00.000Z');
});

test('full chart names for matched calls, texts and voicemail; unknown caller last four', async () => {
  const inputs = { calls: [{ patientId: id }], texts: [{ patientId: id }], voicemails: [{ patientId: id }], mail: [], refills: null };
  let lookups = 0;
  const identity = await B.loadChartNames(inputs, async (p) => { lookups += 1; assert.equal(p, `/patients/${id}/`); return chart(); });
  assert.equal(lookups, 1);
  const b = B.composeBrief({ nowMs: NOW, window: B.overnightWindow(NOW, null), ...identity,
    calls: [{ patientId: id, direction: 'Inbound', missed: true, startTime: iso(5) }, { direction: 'Inbound', missed: true, startTime: iso(4), externalPhone: '+15550000002' }],
    texts: [{ patientId: id, direction: 'Inbound', creationTime: iso(3) }],
    voicemails: [{ patientId: id, direction: 'Inbound', creationTime: iso(2) }],
  });
  assert.equal(b.body.match(/Jane Example \(chart 100000000001\)/g).length, 3);
  assert.match(b.body, /caller …0002/);
  assert.deepEqual(b.patientIds, [id]);
});

test('failed or wrong-chart name lookup keeps chart with unavailable warning', async () => {
  const inp = { calls: [{ patientId: id }], texts: [], voicemails: [], mail: [] };
  for (const get of [async () => { throw new Error('Jane Example PRIVATE'); }, async () => ({ id: '100000000099', first_name: 'Other', last_name: 'Example' })]) {
    const identity = await B.loadChartNames(inp, get);
    assert.equal(identity.lookupErrors, 1); assert.equal(identity.names.size, 0);
    const b = B.composeBrief({ nowMs: NOW, window: B.overnightWindow(NOW, null), ...identity,
      calls: [{ patientId: id, direction: 'Inbound', missed: true, startTime: iso(5) }] });
    assert.match(b.body, /Name unavailable \(chart 100000000001\)/);
    assert.match(b.body, /Chart names unavailable for 1/);
    assert.doesNotMatch(b.body, /PRIVATE|Other Example/);
  }
});

test('PCP-fix and mail show allowed names/date only; no subjects or medication names', () => {
  const refills = { generatedAtMs: NOW, providers: { unassigned: { providerId: 'unassigned', items: [{ chartId: id, drug: 'Forbidden Medication', pcpLookupError: 'PCP_MISSING' }] } } };
  const mail = [
    { patientId: id, direction: 'inbound', internalDate: iso(30), subject: 'Forbidden Subject', from: 'Not Chart Name <sender@example.invalid>', viaGroups: ['care@primecarevip.com'] },
    { direction: 'inbound', internalDate: iso(20), subject: 'Secret Second Subject', from: 'Sam Example <sam@example.invalid>' },
  ];
  const b = B.composeBrief({ nowMs: NOW, window: B.overnightWindow(NOW, null), refills, mail, names: new Map([[id, 'Jane Example']]) });
  assert.match(b.body, /Jane Example \(chart 100000000001\): PCP_MISSING/);
  assert.match(b.body, /Sat, Dec 12: Not Chart Name \(via care@\)/);
  assert.match(b.body, /Sam Example/);
  assert.doesNotMatch(b.body, /Forbidden|Secret Second|sender@example|sam@example/);
});

test('returned communications and replied threads are excluded', () => {
  const b = B.composeBrief({ nowMs: NOW, window: B.overnightWindow(NOW, null),
    calls: [{ patientId: id, direction: 'Inbound', missed: true, startTime: iso(5), externalPhone: '+15550000001' }, { direction: 'Outbound', startTime: iso(4), externalPhone: '+15550000001' }],
    mail: [{ direction: 'inbound', threadId: 'fake-thread', internalDate: iso(30), from: 'Jane Example <jane@example.invalid>' }, { direction: 'outbound', threadId: 'fake-thread', internalDate: iso(20) }] });
  assert.doesNotMatch(b.body, /chart 100000000001|Jane Example/);
});

test('recap queries include Friday and do not silently cap at 48 hours', async () => {
  const db = fakeDb({ ops_calls: [{ patientId: id, direction: 'Inbound', missed: true, startTime: '2026-12-11T23:00:00Z' }] });
  const inp = await B.loadInputs(db, NOW);
  assert.equal(inp.calls.length, 1);
  assert.equal(db.queries.find((q) => q.name === 'ops_calls').value, '2026-12-11T22:00:00.000Z');
});

test('each overflowing recap section says +N more, including PCP fix and mail', () => {
  const rows = Array.from({ length: 53 }, () => ({ direction: 'Inbound', missed: true, startTime: iso(5), creationTime: iso(5), externalPhone: '+15550000001' }));
  const refills = { generatedAtMs: NOW, providers: { unassigned: { providerId: 'unassigned', items: Array.from({ length: 53 }, () => ({ chartId: id, pcpLookupError: 'PCP_MISSING' })) } } };
  const b = B.composeBrief({ nowMs: NOW, window: B.overnightWindow(NOW, null), refills, calls: rows, texts: rows, voicemails: rows,
    mail: rows.map(() => ({ direction: 'inbound', internalDate: iso(30), from: 'Sam Example <sam@example.invalid>' })) });
  assert.equal(b.body.match(/\+\d+ more \(section limit\)/g).length, 5);
  assert.match(b.body, /Weekend recap: Fri 5:00 PM to Mon 5:00 AM ET/);
});

test('only info@ allowed; overriding allow cannot enable another recipient, zero network', async () => {
  let calls = 0;
  const s = S.createInfoSender({ allow: ['other@primecarevip.com'], fetchImpl: async () => { calls += 1; throw new Error('network forbidden'); } });
  assert.doesNotThrow(() => S.assertRecipients(['INFO@primecarevip.com']));
  for (const to of [['other@primecarevip.com'], ['info@primecarevip.com', 'member@example.invalid'], [], ['info@primecarevip.com.example.invalid']]) {
    await assert.rejects(s.send({ to, subject: 'fake', text: 'fake' }), /SEND_/);
  }
  assert.equal(calls, 0);
});

test('raw message strips header injection', () => {
  const raw = S.buildRaw({ to: ['info@primecarevip.com'], subject: 'Hi\r\nBcc: x@example.invalid', text: 'body' });
  const dec = Buffer.from(raw, 'base64url').toString();
  assert.doesNotMatch(dec, /\r\nBcc:/);
});

test('Gmail timeout covers a hung send and aborts it with a content-free error', async () => {
  let signal;
  const fetchImpl = async (url, opts) => {
    if (url.endsWith('/email')) return { ok: true, text: async () => 'fake-service@example.invalid' };
    if (url.includes('metadata')) return { ok: true, json: async () => ({ access_token: 'fake-runtime' }) };
    if (url.includes('signJwt')) return { ok: true, json: async () => ({ signedJwt: 'fake-jwt' }) };
    if (url.includes('oauth2')) return { ok: true, json: async () => ({ access_token: 'fake-access' }) };
    signal = opts.signal; return new Promise(() => {});
  };
  const s = S.createInfoSender({ fetchImpl, timeoutMs: 10 });
  await assert.rejects(s.send({ to: ['info@primecarevip.com'], subject: 'fake', text: 'Jane Example' }), /GMAIL_SEND_TIMEOUT/);
  assert.equal(signal.aborted, true);
});

test('once a day; failed/uncertain claims held; other claim errors fail closed', async () => {
  const db = fakeDb(); const sent = [];
  const send = { send: async (m) => { sent.push(m); return { id: 'fake-gmail' }; } };
  assert.equal((await B.runMorningBrief(options(db, { sender: send }))).emailed, true);
  assert.equal((await B.runMorningBrief(options(db, { sender: send }))).reason, 'ALREADY_SENT_TODAY');
  assert.equal(sent.length, 1); assert.deepEqual(sent[0].to, ['info@primecarevip.com']);
  const db2 = fakeDb();
  await assert.rejects(B.runMorningBrief(options(db2, { sender: { send: async () => { throw new Error('Jane Example Forbidden Subject'); } } })), /BRIEF_SEND_FAILED/);
  assert.equal(db2.docs.has('ops_sync_state/morningBrief_sent_2026-12-14'), true);
  assert.equal((await B.runMorningBrief(options(db2))).reason, 'ALREADY_SENT_TODAY');
  const db3 = fakeDb(); db3.runTransaction = async () => { throw new Error('Jane Example permission denied'); };
  await assert.rejects(B.runMorningBrief(options(db3)), /BRIEF_CLAIM_FAILED/);
});

test('full name saved only to brief/email; scheduler logs, health and backstop never get details', async () => {
  const db = fakeDb({ ops_calls: [{ patientId: id, direction: 'Inbound', missed: true, startTime: iso(5) }] });
  let stored; const messages = [];
  const run = (o) => B.runMorningBrief({ ...o, nowMs: NOW, getChart: chart, writeBrief: async (_, __, b) => { stored = b; return 'fake-brief'; } });
  const h = tickHarness({ db, env: { MORNING_BRIEF_ENABLED: 'true' }, run, senderImpl: { send: async (m) => { messages.push(m); return { id: 'fake-gmail' }; } } });
  await h.tick();
  assert.match(stored.body, /Jane Example \(chart 100000000001\)/);
  assert.match(messages[0].text, /Jane Example/);
  assert.doesNotMatch(JSON.stringify([h.logs, [...db.docs]]), /Jane Example|100000000001/);
  const failureDb = fakeDb();
  const badRun = (o) => B.runMorningBrief({ ...o, nowMs: NOW, getChart: chart, writeBrief: async () => { throw new Error('Jane Example Forbidden Subject Medication'); } });
  const failed = tickHarness({ db: failureDb, env: { MORNING_BRIEF_ENABLED: 'true' }, run: badRun });
  await assert.rejects(failed.tick(), /BRIEF_BUILD_FAILED/);
  assert.ok([...failureDb.docs.keys()].some((k) => k.startsWith('ops_backstop/')));
  assert.doesNotMatch(JSON.stringify([failed.logs, [...failureDb.docs]]), /Jane Example|Forbidden Subject|Medication|100000000001/);
});


test('long full-name multi-section recap stays below the real brief writer size limit', async () => {
  const longName = 'Jane ' + 'Example'.repeat(18);
  const communications = Array.from({ length: 53 }, () => ({ patientId: id, direction: 'Inbound', missed: true, startTime: iso(5), creationTime: iso(5) }));
  const providers = { unassigned: { providerId: 'unassigned', items: Array.from({ length: 53 }, () => ({ chartId: id, pcpLookupError: 'PCP_MISSING' })) } };
  for (let i = 0; i < 53; i += 1) providers[i] = { providerId: String(i), name: longName, counts: { pending: 1, controlled: 0, duplicate: 0 }, items: [] };
  const b = B.composeBrief({ nowMs: NOW, window: B.overnightWindow(NOW, null), names: new Map([[id, longName]]),
    refills: { generatedAtMs: NOW, providers }, calls: communications, texts: communications, voicemails: communications,
    mail: communications.map(() => ({ patientId: id, direction: 'inbound', internalDate: iso(30), from: 'Fake <fake@example.invalid>' })) });
  assert.ok(b.body.length < 20000, `body size ${b.body.length}`);
  assert.equal(b.body.match(/\+\d+ more \(section limit\)/g).length, 6);
  const db = fakeDb();
  await R.writeBrief(db, FV, { routine: 'morningBrief', runKey: '2026-12-14', ...b });
  assert.equal(db.docs.get('ops_briefs/morningBrief_2026-12-14').body, b.body);
});
