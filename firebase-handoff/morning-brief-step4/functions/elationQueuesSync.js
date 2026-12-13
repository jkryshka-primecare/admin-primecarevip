// functions/elationQueuesSync.js
// #656 — Every 20 minutes from 5:00 AM, every day: gather the Elation refill queue.
// Off until ELATION_QUEUES_ENABLED=true. READ-ONLY toward Elation; sends nothing.
// Logic and safety notes: core/services/ops/elationRefillQueue.js.

const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { log, logError } = require('./middleware/logger');
const { elationGet, elationGetAll } = require('./core/services/elation/client');
const { syncRefillQueue } = require('./core/services/ops/elationRefillQueue');
const { recordRun } = require('./core/services/ops/opsHealth');

const LEASE_MS = 19 * 60 * 1000;

async function withLease(db, name, fn) {
  const ref = db.doc(`ops_sync_state/lease_${name}`);
  const now = Date.now();
  const got = await db.runTransaction(async (tx) => {
    const cur = await tx.get(ref);
    if (cur.exists && (cur.get('expiresAtMs') || 0) > now) return false;
    tx.set(ref, { expiresAtMs: now + LEASE_MS, takenAt: FieldValue.serverTimestamp() });
    return true;
  });
  if (!got) { log(name, 'lease-held', {}); return null; }
  try { return await fn(); } finally { await ref.set({ expiresAtMs: 0 }, { merge: true }); }
}

// Every 20 minutes, 5:00 AM through 4:40 AM next day = round the clock, anchored at 5:00.
const elationQueuesTick = onSchedule(
  { schedule: '0,20,40 * * * *', timeZone: 'America/New_York', timeoutSeconds: 540, memory: '1GiB', retryCount: 0, secrets: ['ELATION_CLIENT_ID', 'ELATION_CLIENT_SECRET'] },
  async () => {
    if (process.env.ELATION_QUEUES_ENABLED !== 'true') return;
    if (!admin.apps.length) admin.initializeApp();
    const db = admin.firestore();
    try {
      const stats = await withLease(db, 'elationRefills', () => syncRefillQueue({
        db, FieldValue, elation: { get: elationGet, getAll: elationGetAll },
      }));
      if (stats) { log('elationQueuesTick', 'done', stats); await recordRun(db, FieldValue, 'elationRefills', 'ok');
        await db.doc('ops_health/elationRefills').set({ lastPcpLookupErrors: stats.pcpLookupErrors || 0 }, { merge: true }); }
    } catch (e) {
      await recordRun(db, FieldValue, 'elationRefills', 'failed', e);
      logError('elationQueuesTick', 'failed', e, { reason: e && e.reason });
      throw e;
    }
  },
);

module.exports = { elationQueuesTick };
