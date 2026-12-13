// functions/core/services/ops/opsHealth.js
// #648 — Ops automation health check (Grok Bot replacement backstop).
// Each ops tick records its outcome in ops_health/{routine}; an hourly check marks a routine
// late (no success in its window) or failing (3+ failures in a row) and opens/resolves an
// admin-read ops_alerts entry. READ/RECORD ONLY: nothing is ever sent to members or vendors.

const MIN = 60 * 1000;
const FAIL_STREAK = 3;

// Expected cadence of each Firebase-native ops routine. `flag` = env switch that must be 'true'.
const REGISTRY = [
  { routine: 'ringcentralSync', label: 'RingCentral calls/texts sync', everyMs: 5 * MIN },
  { routine: 'ringcentralRecordings', label: 'Call recording saves', everyMs: 5 * MIN },
  { routine: 'mailSync', label: 'info@/care@ mail sync', everyMs: 5 * MIN, flag: 'MAIL_SYNC_ENABLED' },
  { routine: 'callTranscripts', label: 'Call transcription', everyMs: 10 * MIN, flag: 'TRANSCRIPTION_ENABLED' },
  { routine: 'elationRefills', label: 'Elation refill queue (every 20 min)', everyMs: 20 * MIN, flag: 'ELATION_QUEUES_ENABLED' },
  { routine: 'morningBrief', label: 'Morning brief (5:00 AM, trial to info@)', everyMs: 24 * 60 * MIN, flag: 'MORNING_BRIEF_ENABLED' },
  { routine: 'callTranscriptsCleanup', label: 'Transcript 6-year cleanup', everyMs: 24 * 60 * MIN },
];

function lateAfterMs(everyMs) { return everyMs * 3 + 15 * MIN; }

/** Short, PHI-free failure code: only an explicit reason/status, never the raw message. */
function failureCode(e) {
  const r = e && (e.reason || e.code);
  if (typeof r === 'string' && /^[A-Z0-9_]{2,64}$/.test(r)) return r;
  if (e && Number.isInteger(e.status)) return `HTTP_${e.status}`;
  return 'UNKNOWN';
}

/** Record one run outcome. Never throws (a health write must not break the routine). */
async function recordRun(db, FieldValue, routine, outcome, err) {
  try {
    const ref = db.doc(`ops_health/${routine}`);
    if (outcome === 'ok') {
      await ref.set({ routine, lastRunAt: FieldValue.serverTimestamp(), lastSuccessAtMs: Date.now(), consecutiveFailures: 0, lastOutcome: 'ok' }, { merge: true });
    } else {
      await ref.set({ routine, lastRunAt: FieldValue.serverTimestamp(), lastFailureAtMs: Date.now(), lastFailureCode: failureCode(err), consecutiveFailures: FieldValue.increment(1), lastOutcome: 'failed' }, { merge: true });
    }
  } catch (_) { /* swallow */ }
}

/** Pure: status for one routine. */
function evaluate(entry, state, nowMs, env) {
  if (entry.flag && env[entry.flag] !== 'true') return 'off';
  const s = state || {};
  if ((s.consecutiveFailures || 0) >= FAIL_STREAK) return 'failing';
  const anchor = s.lastSuccessAtMs || s.firstSeenAtMs || null;
  if (!anchor) return 'no_data';
  return nowMs - anchor > lateAfterMs(entry.everyMs) ? 'late' : 'ok';
}

const UNHEALTHY = new Set(['late', 'failing']);

async function runHealthCheck({ db, FieldValue, nowMs = Date.now(), env = process.env }) {
  const counts = { ok: 0, late: 0, failing: 0, off: 0, no_data: 0, opened: 0, resolved: 0 };
  for (const entry of REGISTRY) {
    const ref = db.doc(`ops_health/${entry.routine}`);
    const status = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const state = snap.exists ? snap.data() : {};
      const st = evaluate(entry, state, nowMs, env);
      const patch = { routine: entry.routine, label: entry.label, everyMinutes: entry.everyMs / MIN, status: st, checkedAtMs: nowMs };
      // First time a routine is watched while switched on, start its window now.
      if (!state.firstSeenAtMs && st !== 'off') patch.firstSeenAtMs = nowMs;
      if (UNHEALTHY.has(st) && !state.openAlertId) {
        const a = db.collection('ops_alerts').doc();
        tx.set(a, { routine: entry.routine, label: entry.label, status: st, failureCode: state.lastFailureCode || null, openedAt: FieldValue.serverTimestamp(), openedAtMs: nowMs, resolvedAtMs: null });
        patch.openAlertId = a.id;
      } else if (!UNHEALTHY.has(st) && state.openAlertId) {
        tx.set(db.doc(`ops_alerts/${state.openAlertId}`), { resolvedAtMs: nowMs, resolvedStatus: st }, { merge: true });
        patch.openAlertId = null;
      } else if (UNHEALTHY.has(st) && state.openAlertId) {
        tx.set(db.doc(`ops_alerts/${state.openAlertId}`), { status: st, failureCode: state.lastFailureCode || null }, { merge: true });
      }
      tx.set(ref, patch, { merge: true });
      return { st, opened: UNHEALTHY.has(st) && !state.openAlertId, resolved: !UNHEALTHY.has(st) && !!state.openAlertId };
    });
    counts[status.st] += 1; if (status.opened) counts.opened += 1; if (status.resolved) counts.resolved += 1;
  }
  return counts;
}

module.exports = { REGISTRY, FAIL_STREAK, lateAfterMs, failureCode, recordRun, evaluate, runHealthCheck };
