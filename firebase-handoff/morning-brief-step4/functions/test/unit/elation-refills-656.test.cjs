// #656 — Elation refill queue (pure). Fake data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const Q = require('../../core/services/ops/elationRefillQueue');

const NOW = Date.parse('2026-12-13T10:00:00Z');
const phys = [
  { id: 901, first_name: 'Pcp', last_name: 'Doc', email: 'pcp@example.invalid', is_active: true },
  { id: 902, first_name: 'Active', last_name: 'Prov', email: 'a@example.invalid', is_active: true },
  { id: 903, first_name: 'Gone', last_name: 'Prov', email: 'g@example.invalid', is_active: false },
  { id: 904, first_name: 'Prime Care', last_name: 'Calendar', is_active: true },
];
const pts = new Map([
  ['100000000001', { first_name: 'Fixture', last_name: 'Alpha', primary_physician: 901 }],
  ['100000000002', { first_name: 'Test', last_name: 'Kieffer', primary_physician: 901 }],
  ['100000000003', { first_name: 'Fixture', last_name: 'Nopcp' }],
  ['100000000004', { first_name: 'Fixture', last_name: 'Oldpcp', primary_physician: 903 }],
]);
const med = (o) => ({ patient: 100000000001, prescribing_physician: 902, medication: { name: 'Drug A' }, created_date: '2026-12-10T00:00:00Z', ...o });
const run = (meds) => Q.buildQueue({ meds, physicians: phys, patients: pts, nowMs: NOW });

test('only unsigned, undeleted, non-documented drafts count', () => {
  assert.equal(Q.isUnsignedDraft(med({})), true);
  assert.equal(Q.isUnsignedDraft(med({ signed_date: 'x' })), false);
  assert.equal(Q.isUnsignedDraft(med({ deleted_date: 'x' })), false);
  assert.equal(Q.isUnsignedDraft(med({ is_doc_med: true })), false);
});

test('active providers exclude inactive and the calendar pseudo-provider', () => {
  assert.deepEqual([...Q.activeProviders(phys).keys()], ['901', '902']);
});

test('flags and test-chart exclusion', () => {
  const q = run([
    med({}), med({}),
    med({ medication: { name: 'Ctl', is_controlled: true }, order_type: 'DoseChange', created_date: '2026-11-01T00:00:00Z' }),
    med({ patient: 100000000002 }), med({ signed_date: '2026-12-11' }),
  ]);
  assert.equal(q.counts.drafts, 3);
  const a = q.providers['902'];
  assert.equal(a.counts.duplicate, 2);
  assert.equal(a.counts.controlled, 1);
  assert.equal(a.items[0].drug, 'Ctl');
  assert.equal(a.items[0].doseChange, true);
  assert.ok(a.items[0].waitingDays > 7);
  assert.equal(a.items[1].waitingDays, null);
  assert.equal(a.items[0].member, 'Fixture A.');
});

test('active prescriber is unchanged', () => {
  const q = run([med({})]);
  const i = q.providers['902'].items[0];
  assert.equal(i.assignedBy, 'prescriber');
  assert.equal(i.pcpLookupError, null);
  assert.equal(q.providers['901'], undefined);
});

test('inactive prescriber goes to the chart PCP', () => {
  const q = run([med({ prescribing_physician: 903 })]);
  const i = q.providers['901'].items[0];
  assert.equal(i.assignedBy, 'chart_pcp');
  assert.equal(i.pcpLookupError, null);
  assert.equal(q.counts.pcpLookupErrors, 0);
});

test('missing prescriber goes to the chart PCP', () => {
  const q = run([med({ prescribing_physician: null })]);
  assert.equal(q.providers['901'].items[0].assignedBy, 'chart_pcp');
  assert.deepEqual(q.problems, []);
});

test('failed chart lookup or missing PCP is flagged and kept', () => {
  const q = run([
    med({ prescribing_physician: null, patient: 100000000099 }), // chart lookup failed
    med({ prescribing_physician: null, patient: 100000000003 }), // no PCP on chart
    med({ prescribing_physician: 903, patient: 100000000004 }),  // PCP inactive
  ]);
  const u = q.providers.unassigned;
  assert.equal(u.counts.pending, 3);
  assert.deepEqual(u.items.map((i) => i.pcpLookupError).sort(), ['CHART_LOOKUP_FAILED', 'PCP_MISSING', 'PCP_NOT_ACTIVE']);
  assert.ok(u.items.every((i) => i.assignedBy === 'chart_pcp'));
  assert.equal(q.counts.pcpLookupErrors, 3);
  assert.deepEqual(q.problems, ['PCP_LOOKUP_ERRORS']);
  assert.equal(q.counts.drafts, 3);
});

test('sync is GET-only and writes one snapshot', async () => {
  const calls = []; const writes = [];
  const elation = {
    getAll: async (p) => { calls.push(['getAll', p]); return p === '/physicians/' ? phys : [med({})]; },
    get: async (p) => { calls.push(['get', p]); return pts.get('100000000001'); },
  };
  const db = { doc: (path) => ({ set: async (d) => writes.push([path, d]) }) };
  const s = await Q.syncRefillQueue({ db, FieldValue: { serverTimestamp: () => 'ts' }, elation, nowMs: NOW });
  assert.equal(s.drafts, 1);
  assert.equal(writes.length, 1);
  assert.equal(writes[0][0], 'ops_elation_queues/refills');
  assert.deepEqual(calls.map((c) => c[1]), ['/physicians/', '/medications/', '/patients/100000000001/']);
});
