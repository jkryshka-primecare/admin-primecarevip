// #656 step 3 — only fake members, physicians and addresses; no live service calls.
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../../core/services/ops/morningBrief');
const P = require('../../core/services/ops/providerBriefs');
const R = require('../../core/services/ops/providerRoster');
const S = require('../../core/services/gmail/infoSender');
const Ops = require('../../core/services/ops/opsRecords');
const NOW = Date.parse('2026-12-14T10:00:00Z');
const enabled = { MORNING_BRIEF_ENABLED: 'true', PROVIDER_BRIEFS_ENABLED: 'true' };
const A = '100000000001'; const C = '100000000002'; const X = '100000000003';
const iso = (h) => new Date(NOW - h * 3600000).toISOString();
const rawRoster = [
  { id: 901, is_active: true, first_name: 'Alpha', last_name: 'Example', email: 'fake-provider-a@primecarevip.com' },
  { id: 902, is_active: true, first_name: 'Beta', last_name: 'Example', email: 'fake-provider-b@primecarevip.com' },
  { id: 903, is_active: true, first_name: 'Empty', last_name: 'Example', email: 'fake-provider-c@primecarevip.com' },
];
const roster = R.providerRoster(rawRoster);
const identity = { names: new Map([[A, 'Jane Example'], [C, 'Ben Example'], [X, 'Unassigned Example']]), chartPcps: new Map([[A, '901'], [C, '902']]) };
function fixture() {
  const group = (id, chartId) => ({ providerId: id, name: 'Fake Provider', counts: { pending: 1, controlled: 0, duplicate: 0 }, items: [{ chartId, assignedBy: 'chart_pcp', drug: 'Forbidden Medication' }] });
  return { window: B.overnightWindow(NOW, null), refills: { generatedAtMs: NOW, providers: {
    901: group('901', A), 902: group('902', C), unassigned: { providerId: 'unassigned', items: [{ chartId: X, pcpLookupError: 'PCP_MISSING', drug: 'Forbidden Medication' }] },
  } },
  calls: [A, C, X, null].map((patientId, i) => ({ patientId, direction: 'Inbound', missed: true, startTime: iso(5), externalPhone: `+1555000000${i + 1}` })),
  texts: [A, C, null].map((patientId) => ({ patientId, direction: 'Inbound', creationTime: iso(4) })),
  voicemails: [A, C, null].map((patientId) => ({ patientId, direction: 'Inbound', creationTime: iso(3) })),
  mail: [A, C, null].map((patientId) => ({ patientId, direction: 'inbound', internalDate: iso(30), from: 'Sender Example <sender@example.invalid>', subject: 'Forbidden Subject' })) };
}
function fakeDb(records = {}) {
  const docs = new Map(); let lock = Promise.resolve(); let failAudit = false;
  const ref = (p) => ({ path: p,
    get: async () => ({ exists: docs.has(p), data: () => docs.get(p), get: (k) => (docs.get(p) || {})[k] }),
    create: async (v) => { if (docs.has(p)) throw Object.assign(new Error('exists'), { code: 6 }); docs.set(p, v); },
    set: async (v) => { if (failAudit && p.startsWith('ops_audit_log')) throw new Error('fake audit failure'); docs.set(p, { ...docs.get(p), ...v }); },
    delete: async () => docs.delete(p),
  });
  return { docs, setFailAudit: () => { failAudit = true; }, doc: ref,
    collection: (name) => { let field, value; const q = { where: (f, _, v) => { field = f; value = v; return q; }, get: async () => ({ docs: (records[name] || []).filter((r) => !field || r[field] >= value).map((r) => ({ data: () => r })) }) }; return q; },
    runTransaction: async (fn) => {
      let release; const previous = lock; lock = new Promise((r) => { release = r; }); await previous;
      const writes = [];
      try {
        const value = await fn({ get: (r) => r.get(), create: (r, v) => { if (docs.has(r.path) || failAudit && r.path.startsWith('ops_audit_log')) throw new Error('fake transaction denied'); writes.push([r.path, v]); }, set: (r, v) => { writes.push([r.path, { ...docs.get(r.path), ...v }]); } });
        for (const [p, v] of writes) docs.set(p, v);
        return value;
      } finally { release(); }
    },
  };
}
const FieldValue = { serverTimestamp: () => 'fake-timestamp' };
function writes() {
  const briefs = [];
  return { briefs, writeBrief: async (_, __, b) => { briefs.push(b); return `morningBrief_${b.runKey}`; } };
}
function options(db, overrides = {}) { return { db, FieldValue, writeBrief: writes().writeBrief, inputs: fixture(), identity, nowMs: NOW, env: enabled, getRoster: async () => roster, sender: { send: async () => {} }, ...overrides }; }

test('Elation roster uses explicit active providers, not inactive/calendar/unknown/outside-domain', () => {
  const list = R.providerRoster([...rawRoster,
    { id: 904, is_active: false, email: 'inactive@primecarevip.com' },
    { id: 905, email: 'unknown@primecarevip.com' },
    { id: 906, is_active: true, first_name: 'Prime Care', last_name: 'Calendar', email: 'calendar@primecarevip.com' },
    { id: 907, is_active: true, email: 'fake@example.invalid' },
  ]);
  assert.deepEqual(list.map((p) => p.staffId), ['901', '902', '903']);
});

test('shared addresses and duplicate physician IDs are rejected as ambiguous', () => {
  assert.deepEqual(R.providerRoster([rawRoster[0], { ...rawRoster[0], id: 904 }]), []);
  assert.deepEqual(R.providerRoster([rawRoster[0], { ...rawRoster[0], email: 'another@primecarevip.com' }]), []);
});

test('provider never sees another provider members or unmatched/PCP-error items', async () => {
  const db = fakeDb(); const w = writes(); const sent = [];
  const result = await P.runProviderBriefs(options(db, { writeBrief: w.writeBrief, sender: { send: async (m) => sent.push(m) } }));
  assert.equal(sent.length, 2); assert.equal(result.counts.sent, 2); assert.equal(result.counts.empty, 1);
  for (const [staffId, ownName, otherName, ownId, otherId] of [['901', 'Jane Example', 'Ben Example', A, C], ['902', 'Ben Example', 'Jane Example', C, A]]) {
    const m = sent.find((m) => m.staffId === staffId);
    assert.match(m.text, new RegExp(`${ownName} \\(chart ${ownId}\\)`));
    assert.doesNotMatch(m.text, new RegExp(`${otherName}|${otherId}|${X}|Unassigned Example|caller|Needs PCP fix|Forbidden Subject|Forbidden Medication`));
    assert.deepEqual(m.to, [roster.find((r) => r.staffId === staffId).email]);
    const brief = w.briefs.find((b) => b.runKey.includes(staffId));
    assert.deepEqual(brief.patientIds, [ownId]);
  }
  assert.equal(sent[0].text.includes('Trial copy'), false);
});

test('active-prescriber refill routing remains allowed even if another provider is PCP', () => {
  const inputs = fixture(); inputs.refills.providers['901'].items[0] = { chartId: C, assignedBy: 'prescriber' };
  const own = P.providerInputs(inputs, identity, roster[0], NOW);
  assert.deepEqual(own.refills.providers['901'].items.map((i) => i.chartId), [C]);
  assert.ok(own.calls.every((r) => r.patientId === A));
});

test('a PCP lookup failure keeps communications out of every provider brief', () => {
  const unknown = { names: identity.names, chartPcps: new Map() };
  const own = P.providerInputs(fixture(), unknown, roster[0], NOW);
  assert.equal(own.calls.length + own.texts.length + own.voicemails.length + own.mail.length, 0);
  assert.equal(own.itemCount, 1); // known routed refill still belongs to the prescriber
});

test('global replies count even when the outbound record has no chart link', () => {
  const input = fixture();
  input.calls.push({ direction: 'Outbound', externalPhone: '+15550000001', startTime: iso(4) });
  input.mail[0].threadId = 'fake-thread';
  input.mail.push({ direction: 'outbound', threadId: 'fake-thread', internalDate: iso(20) });
  const own = P.providerInputs(input, identity, roster[0], NOW);
  assert.equal(own.calls.length, 0); assert.equal(own.mail.length, 0);
});

test('non-provider address or wrong staff ID rejected with zero Google calls', async () => {
  let calls = 0;
  const getRoster = async () => [...roster, { staffId: '999', email: 'fake-nurse@primecarevip.com', kind: 'staff', active: true }];
  const sender = S.createProviderSender({ env: enabled, getRoster, fetchImpl: async () => { calls += 1; throw new Error('must not call'); } });
  for (const [to, staffId] of [['fake-nurse@primecarevip.com', '999'], [roster[0].email, '902'], ['fake@example.invalid', '901'], ['not-on-roster@primecarevip.com', '901']]) {
    await assert.rejects(sender.send({ to: [to], staffId, subject: 'fake', text: 'fake' }), /PROVIDER_RECIPIENT_NOT_ALLOWED/);
  }
  assert.equal(calls, 0);
});

test('provider sender sends as info@ only and verifies roster before transport', async () => {
  let calls = 0; let raw;
  const fetchImpl = async (url, opts) => {
    calls += 1;
    if (url.endsWith('/email')) return { ok: true, text: async () => 'fake-service@example.invalid' };
    if (url.includes('metadata')) return { ok: true, json: async () => ({ access_token: 'fake-runtime' }) };
    if (url.includes('signJwt')) { assert.equal(JSON.parse(JSON.parse(opts.body).payload).sub, S.SENDER); return { ok: true, json: async () => ({ signedJwt: 'fake-jwt' }) }; }
    if (url.includes('oauth2')) return { ok: true, json: async () => ({ access_token: 'fake-access' }) };
    assert.ok(url.includes('/users/info%40primecarevip.com/messages/send')); raw = JSON.parse(opts.body).raw;
    return { ok: true, json: async () => ({ id: 'fake-gmail' }) };
  };
  const sender = S.createProviderSender({ env: enabled, getRoster: async () => roster, fetchImpl });
  await sender.send({ to: [roster[0].email], staffId: '901', subject: 'fake', text: 'fake' });
  assert.equal(calls, 5); assert.match(Buffer.from(raw, 'base64url').toString(), /^From: Prime Care VIP <info@primecarevip.com>/);
});

test('off provider flag means no roster/Firestore reads or sends', async () => {
  let reads = 0; let sends = 0;
  const forbidden = new Proxy({}, { get: () => { reads += 1; throw new Error('no reads'); } });
  const out = await P.runProviderBriefs(options(forbidden, { env: {}, getRoster: async () => { reads += 1; return roster; }, sender: { send: async () => { sends += 1; } } }));
  assert.equal(out.off, true); assert.equal(reads, 0); assert.equal(sends, 0);
  const sender = S.createProviderSender({ env: {}, getRoster: async () => { reads += 1; return roster; }, fetchImpl: async () => { sends += 1; } });
  await assert.rejects(sender.send({ to: [roster[0].email], staffId: '901', text: 'fake' }), /PROVIDER_BRIEFS_OFF/);
  assert.equal(reads, 0); assert.equal(sends, 0);
});

test('atomic claim sends once per provider per day, including concurrent invocations', async () => {
  const db = fakeDb(); const sent = [];
  const opts = options(db, { sender: { send: async (m) => { sent.push(m.staffId); } } });
  await Promise.all([P.runProviderBriefs(opts), P.runProviderBriefs(opts)]);
  assert.deepEqual(sent.sort(), ['901', '902']);
  assert.equal([...db.docs.keys()].filter((p) => p.startsWith('ops_audit_log')).length, 4);
});

test('one provider send failure does not stop others and is reported with no details', async () => {
  const db = fakeDb(); const sent = [];
  const opts = options(db, { sender: { send: async (m) => { sent.push(m.staffId); if (m.staffId === '901') throw new Error('Jane Example PRIVATE SUBJECT'); } } });
  const out = await P.runProviderBriefs(opts);
  assert.equal(out.counts.failed, 1); assert.equal(out.counts.sent, 1); assert.equal(out.counts.empty, 1);
  assert.deepEqual(sent, ['901', '902']);
  assert.match(P.formatProviderSummary(out), /Alpha Example: FAILED/);
  assert.match(P.formatProviderSummary(out), /Empty Example: skipped: nothing to report/);
  assert.doesNotMatch(JSON.stringify([out, [...db.docs]]), /Jane Example|PRIVATE SUBJECT|100000000001/);
  const repeated = await P.runProviderBriefs(opts); assert.deepEqual(sent, ['901', '902']);
  assert.equal(repeated.counts.failed, 1); assert.match(P.formatProviderSummary(repeated), /Alpha Example: FAILED/);
});

test('append-only audits per send record only staff ID, brief ID, count and status', async () => {
  const db = fakeDb(); await P.runProviderBriefs(options(db));
  const audit = [...db.docs.entries()].filter(([p]) => p.startsWith('ops_audit_log'));
  assert.equal(audit.length, 4);
  for (const [, entry] of audit) {
    assert.ok(['901', '902'].includes(entry.recipientStaffId)); assert.equal(entry.itemCount, 4);
    assert.ok(['pending', 'sent'].includes(entry.status)); assert.ok(entry.briefId.startsWith('morningBrief_provider_'));
    assert.doesNotMatch(JSON.stringify(entry), /Jane Example|Ben Example|10000000000|Forbidden|@/);
  }
});

test('claim/audit transaction failure refuses every affected send', async () => {
  const db = fakeDb(); db.setFailAudit(); let sends = 0;
  const out = await P.runProviderBriefs(options(db, { sender: { send: async () => { sends += 1; } } }));
  assert.equal(out.counts.failed, 2); assert.equal(sends, 0); assert.equal(db.docs.size, 0);
});

test('roster failure is held with no provider sends', async () => {
  let sends = 0;
  const out = await P.runProviderBriefs(options(fakeDb(), { getRoster: async () => { throw new Error('upstream private data'); }, sender: { send: async () => { sends += 1; } } }));
  assert.equal(out.rosterFailed, true); assert.equal(sends, 0);
  assert.match(P.formatProviderSummary(out), /roster unavailable/); assert.doesNotMatch(JSON.stringify(out), /upstream private/);
});

test('info@ keeps all members/unmatched/PCP fixes and includes provider failure/skip status', async () => {
  const inp = fixture(); const db = fakeDb({ ops_calls: inp.calls, ops_texts: inp.texts, ops_voicemails: inp.voicemails, ops_mail: inp.mail });
  db.docs.set('ops_elation_queues/refills', inp.refills);
  db.docs.set('ops_health/ringcentralSync', { lastSuccessAtMs: NOW }); db.docs.set('ops_health/mailSync', { lastSuccessAtMs: NOW });
  const sent = []; const w = writes(); let lookups = 0;
  await B.runMorningBrief({ db, FieldValue, nowMs: NOW, env: enabled, getProviderRoster: async () => roster,
    writeBrief: w.writeBrief, sender: { send: async (m) => { sent.push(m); return { id: 'fake-info' }; } },
    providerSender: { send: async (m) => { if (m.staffId === '901') throw new Error('Jane Example SECRET'); } },
    getChart: async (p) => { lookups += 1; const id = /patients\/(\d+)/.exec(p)[1]; return { id, first_name: id === A ? 'Jane' : id === C ? 'Ben' : 'Unassigned', last_name: 'Example', primary_physician: id === A ? 901 : id === C ? 902 : null }; } });
  assert.equal(lookups, 3); assert.equal(sent.length, 2); assert.deepEqual(sent[0].to, [S.SENDER]);
  assert.match(sent[0].text, /Jane Example/); assert.match(sent[0].text, /Ben Example/); assert.match(sent[0].text, /Unassigned Example/);
  assert.match(sent[0].text, /Needs PCP fix/); assert.match(sent[0].text, /caller …0004/);
  assert.match(sent[1].text, /Alpha Example: FAILED/); assert.match(sent[1].text, /Empty Example: skipped: nothing to report/);
  assert.doesNotMatch(sent[0].text, /Forbidden Medication|Forbidden Subject|SECRET/);
});

test('provider flag cannot send when the info sender is disabled', async () => {
  const inp = fixture(); const db = fakeDb({ ops_calls: inp.calls }); db.docs.set('ops_elation_queues/refills', inp.refills);
  db.docs.set('ops_health/ringcentralSync', { lastSuccessAtMs: NOW }); db.docs.set('ops_health/mailSync', { lastSuccessAtMs: NOW });
  let infoSends = 0; let providerSends = 0;
  const out = await B.runMorningBrief({ db, FieldValue, nowMs: NOW, env: enabled, sendInfo: false, getProviderRoster: async () => roster,
    writeBrief: writes().writeBrief, sender: { send: async () => { infoSends += 1; } }, providerSender: { send: async () => { providerSends += 1; } },
    getChart: async (p) => { const id = /patients\/(\d+)/.exec(p)[1]; return { id, first_name: 'Fake', last_name: 'Example', primary_physician: id === A ? 901 : id === C ? 902 : null }; } });
  assert.equal(infoSends, 0); assert.equal(providerSends, 0); assert.equal(out.reason, 'INFO_BRIEFS_OFF');
});

test('provider refill format remains accepted by the real server-only brief writer', async () => {
  const own = P.providerInputs(fixture(), identity, roster[0], NOW);
  const b = B.composeBrief({ ...own, nowMs: NOW, names: identity.names, showRefillMembers: true, audience: 'provider' });
  const db = fakeDb(); await Ops.writeBrief(db, FieldValue, { routine: 'morningBrief', runKey: 'provider_901_2026-12-14', ...b });
  assert.match(db.docs.get('ops_briefs/morningBrief_provider_901_2026-12-14').body, /Jane Example/);
});


test('duplicate or racing attempts cannot overwrite the winning audited email', async () => {
  const db = fakeDb(); const sent = [];
  const ownRoster = [roster[0]];
  const base = options(db, { getRoster: async () => ownRoster, writeBrief: Ops.writeBrief,
    sender: { send: async (m) => { sent.push(m.text); } } });
  const different = fixture(); different.calls = []; different.texts = []; different.voicemails = []; different.mail = [];
  await Promise.all([P.runProviderBriefs(base), P.runProviderBriefs({ ...base, inputs: different })]);
  assert.equal(sent.length, 1);
  const claim = db.docs.get('ops_sync_state/morningBrief_provider_901_2026-12-14');
  const audit = [...db.docs.entries()].filter(([p]) => p.startsWith('ops_audit_log')).map(([,v]) => v).find((v) => v.status === 'sent');
  assert.equal(claim.briefId, audit.briefId);
  const winning = db.docs.get(`ops_briefs/${audit.briefId}`).body;
  assert.equal(winning, sent[0]);
  await P.runProviderBriefs({ ...base, inputs: different });
  assert.equal(db.docs.get(`ops_briefs/${audit.briefId}`).body, winning);
  assert.equal(sent.length, 1);
});
