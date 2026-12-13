// #652 — opsBridge HTTP handler, end to end with fake token verifier and fake Firestore.
// Fake data only: example.invalid emails, fixture IDs, no real people or chart numbers.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const B = require('../../core/services/ops/opsBridge');

const AUD = B.AUDIENCE;
const FV = { serverTimestamp: () => 'TS' };
const ADMIN = { uid: '00000000-0000-4000-8000-000000000001', role: 'admin' };

// Mirrors google-auth-library: a token only verifies for the audience it was minted for.
const TOKENS = {
  good: { aud: AUD, email: B.BRIDGE_SA, email_verified: true },
  otherAud: { aud: 'https://fixture.example.invalid/opsBridge', email: B.BRIDGE_SA, email_verified: true },
  otherSa: { aud: AUD, email: 'fixture-sa@example.invalid', email_verified: true },
  unverified: { aud: AUD, email: B.BRIDGE_SA, email_verified: false },
};
async function verifyIdToken(token, audience) {
  const p = TOKENS[token];
  if (!p) throw new Error('invalid token');
  if (p.aud !== audience) throw new Error('wrong audience');
  return p;
}

function fakeDb({ failAudit = false } = {}) {
  const calls = []; const audits = [];
  const docs = [{ id: 'fixtureTask1', data: () => ({ title: 'Fixture task', createdAtMs: 1 }) }];
  const db = {
    collection(name) {
      calls.push(`collection:${name}`);
      if (name === 'ops_audit_log') {
        return { doc: () => ({ create: async (d) => { calls.push('audit:create'); if (failAudit) throw new Error('audit down'); audits.push(d); } }) };
      }
      return { orderBy: () => ({ limit: () => ({ get: async () => { calls.push(`read:${name}`); return { docs }; } }) }) };
    },
    doc() { calls.push('doc'); throw new Error('unexpected'); },
    getAll() { calls.push('getAll'); throw new Error('unexpected'); },
  };
  return { db, calls, audits };
}

async function call({ token, body, db, audience = AUD }) {
  let dbRequested = 0;
  const handler = B.createBridgeHandler({ verifyIdToken, FieldValue: FV, audience, getDb: () => { dbRequested += 1; return db; } });
  const out = {};
  const req = { method: 'POST', body, get: (h) => (h === 'Authorization' && token !== undefined ? `Bearer ${token}` : undefined) };
  const res = { status(c) { out.status = c; return this; }, json(j) { out.json = j; return this; } };
  await handler(req, res);
  return { ...out, dbRequested };
}
const readBody = (actor = ADMIN) => ({ action: 'read', actor, collection: 'ops_tasks' });

test('missing or invalid token returns 401 and never touches the database', async () => {
  for (const token of [undefined, 'garbage']) {
    const f = fakeDb();
    const r = await call({ token, body: readBody(), db: f.db });
    assert.equal(r.status, 401); assert.equal(r.json.error, 'OPS_UNAUTHENTICATED');
    assert.equal(r.dbRequested, 0); assert.deepEqual(f.calls, []);
  }
});

test('wrong audience, wrong service account or unverified email returns 401', async () => {
  for (const token of ['otherAud', 'otherSa', 'unverified']) {
    const f = fakeDb();
    const r = await call({ token, body: readBody(), db: f.db });
    assert.equal(r.status, 401, token); assert.deepEqual(f.calls, []);
  }
  // A configured audience that differs from the token's is also refused.
  const f = fakeDb();
  const r = await call({ token: 'good', body: readBody(), db: f.db, audience: 'https://fixture.example.invalid/other' });
  assert.equal(r.status, 401); assert.deepEqual(f.calls, []);
});

test('valid token with a non-admin or missing staff member returns 403 with no read or write', async () => {
  for (const actor of [{ uid: ADMIN.uid, role: 'clinical' }, { uid: ADMIN.uid }, undefined]) {
    const f = fakeDb();
    const body = readBody(actor); if (actor === undefined) delete body.actor;
    const r = await call({ token: 'good', body, db: f.db });
    assert.equal(r.status, 403); assert.equal(r.json.error, 'OPS_PERMISSION_DENIED');
    assert.deepEqual(f.calls, [], 'no database read or write');
  }
});

test('valid admin read returns data and writes exactly one audit entry', async () => {
  const f = fakeDb();
  const r = await call({ token: 'good', body: readBody(), db: f.db });
  assert.equal(r.status, 200); assert.equal(r.json.ok, true);
  assert.deepEqual(r.json.records.map((x) => x.id), ['fixtureTask1']);
  assert.equal(f.audits.length, 1);
  assert.equal(f.audits[0].uid, `pcos:${ADMIN.uid}`); assert.equal(f.audits[0].action, 'read');
  assert.deepEqual(f.audits[0].docIds, ['fixtureTask1']);
});

test('if the audit write fails, no records are returned', async () => {
  const f = fakeDb({ failAudit: true });
  const r = await call({ token: 'good', body: readBody(), db: f.db });
  assert.equal(r.status, 500); assert.equal(r.json.ok, false); assert.equal(r.json.error, 'OPS_BRIDGE_FAILED');
  assert.equal(r.json.records, undefined);
  assert.equal(JSON.stringify(r.json).includes('Fixture task'), false);
});

test('audience comes from OPS_BRIDGE_AUDIENCE, defaults to the current URL, and fails closed when malformed', () => {
  assert.equal(B.audienceFrom({}), AUD);
  assert.equal(B.audienceFrom({ OPS_BRIDGE_AUDIENCE: 'https://opsbridge-fixture.a.run.app' }), 'https://opsbridge-fixture.a.run.app');
  assert.equal(B.audienceFrom({ OPS_BRIDGE_AUDIENCE: 'http://insecure.example.invalid' }), null);
  assert.equal(B.audienceFrom({ OPS_BRIDGE_AUDIENCE: 'not a url' }), null);
});
