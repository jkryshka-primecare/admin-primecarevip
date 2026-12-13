// #650 — pure ops-records guards (no network).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const R = require('../../core/services/ops/opsRecords');

test('patient link accepts chart IDs only, never email', () => {
  assert.equal(R.normalizePatientId('100000000001'), '100000000001');
  assert.equal(R.normalizePatientId(null), null);
  assert.throws(() => R.normalizePatientId('fixture@example.invalid'), /OPS_BAD_PATIENT_ID/);
  assert.throws(() => R.normalizePatientId('12a45'), /OPS_BAD_PATIENT_ID/);
});
test('only an approved draft with an approver is sendable', () => {
  assert.equal(R.assertSendable({ status: 'approved', approvedByUid: 'u1' }), true);
  assert.throws(() => R.assertSendable({ status: 'pending_approval' }), /OPS_NOT_APPROVED/);
  assert.throws(() => R.assertSendable({ status: 'approved', approvedByUid: null }), /OPS_NOT_APPROVED/);
  assert.throws(() => R.assertSendable(null), /OPS_NOT_APPROVED/);
});
test('sent is reachable only from approved; terminal states stay terminal', () => {
  for (const [from, tos] of Object.entries(R.DRAFT_MOVES)) {
    assert.equal(tos.includes('sent'), from === 'approved', from);
  }
  for (const t of ['rejected', 'sent', 'cancelled']) assert.deepEqual(R.DRAFT_MOVES[t], []);
});
test('failure codes never carry raw messages', () => {
  assert.equal(R.failureCode({ reason: 'RC_REQUEST_FAILED' }), 'RC_REQUEST_FAILED');
  assert.equal(R.failureCode({ status: 503 }), 'HTTP_503');
  assert.equal(R.failureCode(new Error('patient Test Fixture 000-0000')), 'UNKNOWN');
});
test('audit entries are content-free by construction', () => {
  const e = R.auditEntry({ uid: 'a1', role: 'admin', action: 'read', collection: 'ops_drafts', docIds: ['d1'], body: 'secret', title: 'x', patientId: '100000000001' });
  assert.deepEqual(Object.keys(e).sort(), ['action', 'collection', 'docIds', 'role', 'uid']);
  assert.equal(R.auditEntry({ action: 'draft_sent', collection: 'ops_drafts' }).uid, 'system');
});
test('only admin and super_admin are admin roles', () => {
  for (const r of ['admin', 'super_admin']) assert.equal(R.isAdminRole(r), true);
  for (const r of ['clinical', 'pharmacy', 'billing', 'staff', 'pending', '', undefined]) assert.equal(R.isAdminRole(r), false);
});
