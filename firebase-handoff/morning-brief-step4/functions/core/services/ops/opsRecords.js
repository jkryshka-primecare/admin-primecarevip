// functions/core/services/ops/opsRecords.js
// #650 — Ops records foundation for the Grok Bot migration.
// Shared, server-only writers for the records migrated routines produce:
//   ops_briefs   — reports/briefs, one per routine run (idempotent by runKey)
//   ops_tasks    — staff follow-up items
//   ops_drafts   — outbound drafts that wait for staff approval
//   ops_backstop — failed routine runs held for retry/review
// Run history stays in the existing ops_runs collection.
// RECORD ONLY: nothing here sends anything to members, staff or vendors. Members are
// linked only by an explicit patient (chart) ID, never by email address.
// ACCESS: clients cannot read or write these collections. Admin reads go through
// readOpsRecords (callable opsReadRecords) and every read and status change appends
// one content-free entry to ops_audit_log.

const ROUTINE_RE = /^[a-zA-Z][a-zA-Z0-9]{1,63}$/;
const RUN_KEY_RE = /^[A-Za-z0-9_-]{1,64}$/;
const PATIENT_ID_RE = /^[0-9]{6,20}$/;
const CODE_RE = /^[A-Z0-9_]{2,64}$/;

const TASK_STATUSES = ['open', 'done', 'dismissed'];
const DRAFT_STATUSES = ['pending_approval', 'approved', 'rejected', 'sent', 'cancelled'];
const DRAFT_CHANNELS = ['sms', 'email', 'portal_message', 'elation_pended'];
// Allowed draft status moves. 'sent' is only reachable from 'approved'.
const DRAFT_MOVES = {
  pending_approval: ['approved', 'rejected', 'cancelled'],
  approved: ['sent', 'cancelled'],
  rejected: [], sent: [], cancelled: [],
};
const MAX_TEXT = 20000;
const READABLE = ['ops_briefs', 'ops_tasks', 'ops_drafts', 'ops_backstop'];
const ADMIN_ROLES = ['admin', 'super_admin'];
const MAX_READ = 100;
const DOC_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

function bad(reason) { const e = new Error(reason); e.reason = reason; return e; }
function checkRoutine(r) { if (typeof r !== 'string' || !ROUTINE_RE.test(r)) throw bad('OPS_BAD_ROUTINE'); }
function checkRunKey(k) { if (typeof k !== 'string' || !RUN_KEY_RE.test(k)) throw bad('OPS_BAD_RUN_KEY'); }
function checkText(t, reason, { optional = false } = {}) {
  if (optional && (t === undefined || t === null)) return;
  if (typeof t !== 'string' || !t.trim() || t.length > MAX_TEXT) throw bad(reason);
}

/**
 * Append one audit entry. Content-free by construction: only who, what action, which
 * collection and which document IDs. Pass tx to write inside an existing transaction.
 */
function auditEntry({ uid, role, action, collection, docIds }) {
  return {
    uid: typeof uid === 'string' && uid ? uid : 'system',
    role: typeof role === 'string' && role ? role : 'system',
    action: String(action), collection: String(collection),
    docIds: (docIds || []).map(String).slice(0, MAX_READ),
  };
}
function writeAudit(db, FieldValue, entry, tx) {
  const ref = db.collection('ops_audit_log').doc();
  const doc = { ...auditEntry(entry), at: FieldValue.serverTimestamp() };
  if (tx) tx.create(ref, doc); else return ref.create(doc);
  return null;
}

function isAdminRole(role) { return ADMIN_ROLES.includes(role); }

/**
 * Admin read of one ops collection, by explicit doc IDs or newest-first list.
 * Denies non-admins; writes exactly one audit entry per successful read (fail closed:
 * if the audit write fails, no records are returned).
 */
async function readOpsRecords(db, FieldValue, caller, { collection, docIds, limit } = {}) {
  if (!caller || typeof caller.uid !== 'string' || !caller.uid || !isAdminRole(caller.role)) throw bad('OPS_PERMISSION_DENIED');
  if (!READABLE.includes(collection)) throw bad('OPS_BAD_COLLECTION');
  let docs;
  if (docIds !== undefined) {
    if (!Array.isArray(docIds) || !docIds.length || docIds.length > MAX_READ || !docIds.every((d) => typeof d === 'string' && DOC_ID_RE.test(d))) throw bad('OPS_BAD_DOC_IDS');
    const snaps = await db.getAll(...docIds.map((d) => db.doc(`${collection}/${d}`)));
    docs = snaps.filter((x) => x.exists);
  } else {
    const n = limit === undefined ? 50 : limit;
    if (!Number.isInteger(n) || n < 1 || n > MAX_READ) throw bad('OPS_BAD_LIMIT');
    const order = collection === 'ops_briefs' ? 'updatedAtMs' : (collection === 'ops_backstop' ? 'lastFailureAtMs' : 'createdAtMs');
    docs = (await db.collection(collection).orderBy(order, 'desc').limit(n).get()).docs;
  }
  await writeAudit(db, FieldValue, { uid: caller.uid, role: caller.role, action: 'read', collection, docIds: docs.map((d) => d.id) });
  return docs.map((d) => ({ id: d.id, ...d.data() }));
}

/** Patient link: explicit chart ID only, or null. Email addresses are always rejected. */
function normalizePatientId(v) {
  if (v === undefined || v === null || v === '') return null;
  const s = String(v);
  if (!PATIENT_ID_RE.test(s)) throw bad('OPS_BAD_PATIENT_ID');
  return s;
}

/** PHI-free failure code: explicit reason/status only, never a raw message. */
function failureCode(e) {
  const r = e && (e.reason || e.code);
  if (typeof r === 'string' && CODE_RE.test(r)) return r;
  if (e && Number.isInteger(e.status)) return `HTTP_${e.status}`;
  return 'UNKNOWN';
}

/** Write (or overwrite) the brief for one routine run. Same routine+runKey => same doc. */
async function writeBrief(db, FieldValue, { routine, runKey, title, body, patientIds = [] }) {
  checkRoutine(routine); checkRunKey(runKey);
  checkText(title, 'OPS_BAD_TITLE'); checkText(body, 'OPS_BAD_BODY');
  if (!Array.isArray(patientIds) || patientIds.length > 500) throw bad('OPS_BAD_PATIENT_ID');
  const ids = [...new Set(patientIds.map(normalizePatientId).filter(Boolean))];
  const id = `${routine}_${runKey}`;
  await db.doc(`ops_briefs/${id}`).set({
    routine, runKey, title, body, patientIds: ids,
    updatedAt: FieldValue.serverTimestamp(), updatedAtMs: Date.now(),
  }, { merge: true });
  return id;
}

/** Create a staff task. Pass dedupeKey to make repeats of the same item a no-op. */
async function createTask(db, FieldValue, { routine, title, detail, patientId, dueAtMs, dedupeKey }) {
  checkRoutine(routine); checkText(title, 'OPS_BAD_TITLE'); checkText(detail, 'OPS_BAD_BODY', { optional: true });
  if (dueAtMs !== undefined && dueAtMs !== null && !Number.isFinite(dueAtMs)) throw bad('OPS_BAD_DUE');
  if (dedupeKey !== undefined) checkRunKey(dedupeKey);
  const doc = {
    routine, title, detail: detail || null, patientId: normalizePatientId(patientId),
    dueAtMs: dueAtMs ?? null, status: 'open',
    createdAt: FieldValue.serverTimestamp(), createdAtMs: Date.now(),
  };
  const ref = dedupeKey ? db.doc(`ops_tasks/${routine}_${dedupeKey}`) : db.collection('ops_tasks').doc();
  const created = await db.runTransaction(async (tx) => {
    if (dedupeKey && (await tx.get(ref)).exists) return false;
    tx.set(ref, doc); return true;
  });
  return { id: ref.id, created };
}

async function setTaskStatus(db, FieldValue, taskId, status, actorUid, actorRole) {
  if (!TASK_STATUSES.includes(status)) throw bad('OPS_BAD_STATUS');
  if (typeof actorUid !== 'string' || !actorUid) throw bad('OPS_ACTOR_REQUIRED');
  const ref = db.doc(`ops_tasks/${taskId}`);
  await db.runTransaction(async (tx) => {
    if (!(await tx.get(ref)).exists) throw bad('OPS_NOT_FOUND');
    tx.set(ref, { status, statusByUid: actorUid, statusAtMs: Date.now(), statusAt: FieldValue.serverTimestamp() }, { merge: true });
    writeAudit(db, FieldValue, { uid: actorUid, role: actorRole, action: `task_${status}`, collection: 'ops_tasks', docIds: [taskId] }, tx);
  });
}

/** Create a draft. Always starts pending staff approval; a routine can never self-approve. */
async function createDraft(db, FieldValue, { routine, channel, body, patientId, subject, dedupeKey }) {
  checkRoutine(routine);
  if (!DRAFT_CHANNELS.includes(channel)) throw bad('OPS_BAD_CHANNEL');
  checkText(body, 'OPS_BAD_BODY'); checkText(subject, 'OPS_BAD_TITLE', { optional: true });
  if (dedupeKey !== undefined) checkRunKey(dedupeKey);
  const now = Date.now();
  const doc = {
    routine, channel, body, subject: subject || null, patientId: normalizePatientId(patientId),
    status: 'pending_approval', approvedByUid: null, approvedAtMs: null,
    history: [{ status: 'pending_approval', atMs: now, byUid: null }],
    createdAt: FieldValue.serverTimestamp(), createdAtMs: now,
  };
  const ref = dedupeKey ? db.doc(`ops_drafts/${routine}_${dedupeKey}`) : db.collection('ops_drafts').doc();
  const created = await db.runTransaction(async (tx) => {
    if (dedupeKey && (await tx.get(ref)).exists) return false;
    tx.set(ref, doc); return true;
  });
  return { id: ref.id, created };
}

/** Move a draft along DRAFT_MOVES. Every move except 'sent' needs a staff actor UID. */
async function moveDraft(db, FieldValue, draftId, to, actorUid, actorRole) {
  if (!DRAFT_STATUSES.includes(to)) throw bad('OPS_BAD_STATUS');
  if (to !== 'sent' && (typeof actorUid !== 'string' || !actorUid)) throw bad('OPS_ACTOR_REQUIRED');
  const ref = db.doc(`ops_drafts/${draftId}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw bad('OPS_NOT_FOUND');
    const d = snap.data();
    if (!(DRAFT_MOVES[d.status] || []).includes(to)) throw bad('OPS_BAD_TRANSITION');
    if (to === 'sent' && !d.approvedByUid) throw bad('OPS_NOT_APPROVED');
    const atMs = Date.now();
    const patch = { status: to, history: [...(d.history || []), { status: to, atMs, byUid: actorUid || null }] };
    if (to === 'approved') { patch.approvedByUid = actorUid; patch.approvedAtMs = atMs; }
    tx.set(ref, patch, { merge: true });
    writeAudit(db, FieldValue, { uid: actorUid, role: actorRole, action: `draft_${to}`, collection: 'ops_drafts', docIds: [draftId] }, tx);
    return to;
  });
}

/** Pure guard every future sender must call before sending a draft. */
function assertSendable(draft) {
  if (!draft || draft.status !== 'approved' || !draft.approvedByUid) throw bad('OPS_NOT_APPROVED');
  return true;
}

/**
 * Run a routine step with a backstop. On failure, hold the run in ops_backstop/{routine_runKey}
 * (PHI-free code, attempt count) and rethrow. A later success for the same run resolves it.
 */
async function withBackstop(db, FieldValue, { routine, runKey }, fn) {
  checkRoutine(routine); checkRunKey(runKey);
  const ref = db.doc(`ops_backstop/${routine}_${runKey}`);
  let out;
  try {
    out = await fn();
  } catch (err) {
    try {
      await ref.set({
        routine, runKey, status: 'held', lastFailureCode: failureCode(err),
        attempts: FieldValue.increment(1), lastFailureAtMs: Date.now(),
        lastFailureAt: FieldValue.serverTimestamp(), resolvedAtMs: null,
      }, { merge: true });
    } catch (_) { /* swallow; the original error still surfaces */ }
    throw err;
  }
  try {
    const snap = await ref.get();
    if (snap.exists && snap.get('status') === 'held') {
      await ref.set({ status: 'resolved', resolvedAtMs: Date.now() }, { merge: true });
    }
  } catch (_) { /* a backstop write must not fail a successful run */ }
  return out;
}

async function listHeldBackstop(db, limit = 50) {
  const q = await db.collection('ops_backstop').where('status', '==', 'held').limit(limit).get();
  return q.docs.map((d) => ({ id: d.id, ...d.data() }));
}

module.exports = {
  TASK_STATUSES, DRAFT_STATUSES, DRAFT_CHANNELS, DRAFT_MOVES, READABLE, ADMIN_ROLES,
  auditEntry, isAdminRole, readOpsRecords, normalizePatientId, failureCode, writeBrief, createTask, setTaskStatus,
  createDraft, moveDraft, assertSendable, withBackstop, listHeldBackstop,
};
