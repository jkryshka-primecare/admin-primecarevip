// #652 — opsBridge caller verification and request validation (no network).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const B = require('../../core/services/ops/opsBridge');

const ok = async () => ({ aud: B.AUDIENCE, email: B.BRIDGE_SA, email_verified: true });

test('only the Prime Care OS service account with a valid token is accepted', async () => {
  assert.equal(await B.verifyBridgeCaller('Bearer t', ok), B.BRIDGE_SA);
  await assert.rejects(B.verifyBridgeCaller(undefined, ok), /OPS_UNAUTHENTICATED/);
  await assert.rejects(B.verifyBridgeCaller('Basic t', ok), /OPS_UNAUTHENTICATED/);
  await assert.rejects(B.verifyBridgeCaller('Bearer t', async () => { throw new Error('expired'); }), /OPS_UNAUTHENTICATED/);
  await assert.rejects(B.verifyBridgeCaller('Bearer t', async () => ({ email: 'other@prive-care-vip.iam.gserviceaccount.com', email_verified: true })), /OPS_UNAUTHENTICATED/);
  await assert.rejects(B.verifyBridgeCaller('Bearer t', async () => ({ email: B.BRIDGE_SA, email_verified: false })), /OPS_UNAUTHENTICATED/);
});

test('token audience is the opsBridge URL', async () => {
  let aud;
  await B.verifyBridgeCaller('Bearer t', async (_t, a) => { aud = a; return { aud: a, email: B.BRIDGE_SA, email_verified: true }; });
  assert.equal(aud, 'https://us-central1-prive-care-vip.cloudfunctions.net/opsBridge');
});

test('non-admin actors and unknown actions are refused before any database call', async () => {
  const db = new Proxy({}, { get() { throw new Error('db touched'); } });
  await assert.rejects(B.runBridgeAction(db, {}, { action: 'read', actor: { uid: 'abcdefgh-1234', role: 'clinical' }, collection: 'ops_tasks' }), /OPS_PERMISSION_DENIED/);
  await assert.rejects(B.runBridgeAction(db, {}, { action: 'read', collection: 'ops_tasks' }), /OPS_PERMISSION_DENIED/);
  await assert.rejects(B.runBridgeAction(db, {}, { action: 'read', actor: { uid: 'bad uid!', role: 'admin' } }), /OPS_PERMISSION_DENIED/);
  await assert.rejects(B.runBridgeAction(db, {}, { action: 'delete', actor: { uid: 'abcdefgh-1234', role: 'admin' } }), /OPS_BAD_REQUEST/);
});

test('a draft can never be marked sent through the bridge', async () => {
  const db = new Proxy({}, { get() { throw new Error('db touched'); } });
  assert.ok(!B.DRAFT_TO.includes('sent'));
  await assert.rejects(B.runBridgeAction(db, {}, { action: 'draft_move', actor: { uid: 'abcdefgh-1234', role: 'admin' }, draftId: 'd1', to: 'sent' }), /OPS_BAD_STATUS/);
});

test('error reasons map to HTTP statuses; unknown errors are 500', () => {
  assert.equal(B.httpStatus({ reason: 'OPS_PERMISSION_DENIED' }), 403);
  assert.equal(B.httpStatus({ reason: 'OPS_BAD_TRANSITION' }), 409);
  assert.equal(B.httpStatus(new Error('x')), 500);
});
