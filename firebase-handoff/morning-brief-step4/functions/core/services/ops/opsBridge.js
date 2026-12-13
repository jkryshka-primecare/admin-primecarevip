// functions/core/services/ops/opsBridge.js
// #652 — Server-to-server bridge so Prime Care OS staff can read and act on ops records.
//
// Prime Care OS keeps read-only Google access. It calls the opsBridge HTTP function with a
// Google ID token for ONE allowed service account; the portal does every audited read and
// change through opsRecords.js. Prime Care OS has already checked the staff member's
// admin/super_admin role; their uid is recorded with a "pcos:" prefix so audit entries
// show where the action came from. Nothing here sends: a draft can never be marked sent.

const R = require('./opsRecords');

const BRIDGE_SA = 'lovable-portal-readonly@prive-care-vip.iam.gserviceaccount.com';
const AUDIENCE = 'https://us-central1-prive-care-vip.cloudfunctions.net/opsBridge'; // default
const AUDIENCE_ENV = 'OPS_BRIDGE_AUDIENCE';

/** Expected token audience: non-secret OPS_BRIDGE_AUDIENCE, else the default URL.
 *  A set-but-malformed value returns null, which rejects every call (fail closed). */
function audienceFrom(env = process.env) {
  const raw = env && env[AUDIENCE_ENV];
  if (raw === undefined || raw === '') return AUDIENCE;
  const v = String(raw).trim();
  return /^https:\/\/[A-Za-z0-9.-]+(\/[A-Za-z0-9._~\/-]*)?$/.test(v) ? v : null;
}
const ACTOR_RE = /^[A-Za-z0-9-]{8,64}$/;
const DOC_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const TASK_TO = ['open', 'done', 'dismissed'];
const DRAFT_TO = ['approved', 'rejected', 'cancelled']; // never 'sent'

const HTTP = {
  OPS_UNAUTHENTICATED: 401, OPS_PERMISSION_DENIED: 403, OPS_BAD_REQUEST: 400,
  OPS_BAD_COLLECTION: 400, OPS_BAD_DOC_IDS: 400, OPS_BAD_LIMIT: 400, OPS_BAD_STATUS: 400,
  OPS_ACTOR_REQUIRED: 400, OPS_NOT_FOUND: 404, OPS_BAD_TRANSITION: 409,
};

function bad(reason) { const e = new Error(reason); e.reason = reason; return e; }

/** Verify the caller is the one allowed Prime Care OS service account. */
async function verifyBridgeCaller(authHeader, verifyIdToken, audience = AUDIENCE) {
  const m = /^Bearer (.+)$/.exec(String(authHeader || ''));
  if (!m || !audience) throw bad('OPS_UNAUTHENTICATED');
  let p;
  try { p = await verifyIdToken(m[1], audience); } catch { throw bad('OPS_UNAUTHENTICATED'); }
  // Exact audience, the one service account, verified email. Any mismatch is unauthenticated.
  if (!p || p.aud !== audience || p.email !== BRIDGE_SA || p.email_verified !== true) throw bad('OPS_UNAUTHENTICATED');
  return p.email;
}

function actorFrom(body) {
  const a = body && body.actor;
  if (!a || typeof a.uid !== 'string' || !ACTOR_RE.test(a.uid) || !R.isAdminRole(a.role)) throw bad('OPS_PERMISSION_DENIED');
  return { uid: `pcos:${a.uid}`, role: a.role };
}

/** Run one bridge action. Returns a JSON-safe result; throws errors with .reason. */
async function runBridgeAction(db, FieldValue, body) {
  if (!body || typeof body !== 'object') throw bad('OPS_BAD_REQUEST');
  const actor = actorFrom(body);
  switch (body.action) {
    case 'read': {
      const records = await R.readOpsRecords(db, FieldValue, actor, { collection: body.collection, docIds: body.docIds, limit: body.limit });
      return { records };
    }
    case 'task_status': {
      if (typeof body.taskId !== 'string' || !DOC_ID_RE.test(body.taskId)) throw bad('OPS_BAD_REQUEST');
      if (!TASK_TO.includes(body.status)) throw bad('OPS_BAD_STATUS');
      await R.setTaskStatus(db, FieldValue, body.taskId, body.status, actor.uid, actor.role);
      return { status: body.status };
    }
    case 'draft_move': {
      if (typeof body.draftId !== 'string' || !DOC_ID_RE.test(body.draftId)) throw bad('OPS_BAD_REQUEST');
      if (!DRAFT_TO.includes(body.to)) throw bad('OPS_BAD_STATUS');
      return { status: await R.moveDraft(db, FieldValue, body.draftId, body.to, actor.uid, actor.role) };
    }
    default: throw bad('OPS_BAD_REQUEST');
  }
}

function httpStatus(e) { return HTTP[e && e.reason] || 500; }

/** HTTP handler. deps: { verifyIdToken, getDb, FieldValue, audience, log }.
 *  The database is only touched after the caller token is verified. */
function createBridgeHandler({ verifyIdToken, getDb, FieldValue, audience = AUDIENCE, log = () => {} }) {
  return async (req, res) => {
    if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'OPS_METHOD' }); return; }
    try {
      await verifyBridgeCaller(req.get('Authorization'), verifyIdToken, audience);
      const result = await runBridgeAction(getDb(), FieldValue, req.body);
      res.status(200).json({ ok: true, ...result });
    } catch (e) {
      const status = httpStatus(e);
      const reason = status === 500 ? 'OPS_BRIDGE_FAILED' : e.reason;
      log('opsBridge', 'rejected', { reason, action: req.body && typeof req.body.action === 'string' ? req.body.action.slice(0, 32) : null });
      res.status(status).json({ ok: false, error: reason });
    }
  };
}

module.exports = { BRIDGE_SA, AUDIENCE, AUDIENCE_ENV, audienceFrom, createBridgeHandler, DRAFT_TO, TASK_TO, verifyBridgeCaller, runBridgeAction, httpStatus };
