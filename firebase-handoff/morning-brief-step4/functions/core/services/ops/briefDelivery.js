// Append-only content-free send history. No member fields accepted by this interface.
const { randomBytes } = require('node:crypto');
function auditRef(db) { return db.doc(`ops_audit_log/brief_${randomBytes(16).toString('hex')}`); }
function auditData(FieldValue, { briefId, recipientStaffId = null, itemCount = 0, status, failureCode = null }) {
  return { uid: 'system:morningBrief', role: 'system', action: 'brief_delivery', collection: 'ops_briefs',
    docIds: [briefId], briefId, recipientStaffId, itemCount, status, failureCode, at: FieldValue.serverTimestamp() };
}
async function claimDelivery({ db, FieldValue, claim, briefId, recipientStaffId, itemCount, nowMs }) {
  const audit = auditRef(db);
  return db.runTransaction(async (tx) => {
    const current = await tx.get(claim);
    if (current.exists) return { taken: false, state: current.data() };
    tx.create(claim, { status: 'pending', claimedAtMs: nowMs, briefId });
    tx.create(audit, auditData(FieldValue, { briefId, recipientStaffId, itemCount, status: 'pending' }));
    return { taken: true };
  });
}
async function finishDelivery({ db, FieldValue, claim, briefId, recipientStaffId, itemCount, status, failureCode = null }) {
  const audit = auditRef(db);
  await db.runTransaction(async (tx) => {
    tx.set(claim, { status, failureCode, changedAtMs: Date.now() }, { merge: true });
    tx.create(audit, auditData(FieldValue, { briefId, recipientStaffId, itemCount, status, failureCode }));
  });
}
module.exports = { claimDelivery, finishDelivery };
