// functions/morningBriefTick.js
// #656 step 2 — 5:00 AM ET every day: Lainey's morning brief, saved to ops_briefs and emailed
// info@ is gated by MORNING_BRIEF_ENABLED; providers require both sending flags.
// Both default off. No patient sends; provider recipients must be on the Elation active roster.
// Logic and safety notes: core/services/ops/morningBrief.js, core/services/gmail/infoSender.js.

const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { log, logError } = require('./middleware/logger');
const { createInfoSender } = require('./core/services/gmail/infoSender');
const { runMorningBrief, etDateKey } = require('./core/services/ops/morningBrief');
const { writeBrief, withBackstop } = require('./core/services/ops/opsRecords');
const { recordRun } = require('./core/services/ops/opsHealth');

const morningBriefTick = onSchedule(
  { schedule: '0 5 * * *', timeZone: 'America/New_York', timeoutSeconds: 540, memory: '512MiB', retryCount: 0, secrets: ['ELATION_CLIENT_ID', 'ELATION_CLIENT_SECRET'] },
  async () => {
    if (process.env.MORNING_BRIEF_ENABLED !== 'true') return;
    if (!admin.apps.length) admin.initializeApp();
    const db = admin.firestore();
    const runKey = etDateKey(Date.now());
    try {
      const out = await withBackstop(db, FieldValue, { routine: 'morningBrief', runKey }, () =>
        runMorningBrief({ db, FieldValue, sender: createInfoSender(), writeBrief, env: process.env, sendInfo: process.env.MORNING_BRIEF_ENABLED === 'true' }));
      log('morningBriefTick', 'done', out);
      await recordRun(db, FieldValue, 'morningBrief', 'ok');
      await db.doc('ops_health/morningBrief').set({ lastChartLookupErrors: out.lookupErrors || 0, ...(out.providerCounts ? { providerBriefCounts: out.providerCounts } : {}) }, { merge: true });
    } catch (e) {
      const reason = ['BRIEF_BUILD_FAILED', 'BRIEF_SEND_FAILED', 'BRIEF_CLAIM_FAILED', 'BRIEF_CONFIRMATION_FAILED', 'PROVIDER_SUMMARY_FAILED'].includes(e && e.reason) ? e.reason : 'BRIEF_RUN_FAILED';
      const safe = Object.assign(new Error(reason), { reason });
      await recordRun(db, FieldValue, 'morningBrief', 'failed', safe);
      logError('morningBriefTick', 'failed', safe, { reason });
      throw safe;
    }
  },
);

module.exports = { morningBriefTick };
