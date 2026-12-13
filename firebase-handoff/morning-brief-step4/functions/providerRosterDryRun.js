// Counts-only admin callable, works while all schedule/send flags are off.
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const { runProviderRosterDryRun } = require('./core/services/ops/providerRosterDryRun');
exports.providerRosterDryRun = onCall({ secrets: ['ELATION_CLIENT_ID', 'ELATION_CLIENT_SECRET'], timeoutSeconds: 120, memory: '256MiB' }, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'OPS_UNAUTHENTICATED');
  const caller = { uid: request.auth.uid, role: request.auth.token.role };
  if (!['admin', 'super_admin'].includes(caller.role)) throw new HttpsError('permission-denied', 'OPS_PERMISSION_DENIED');
  if (!admin.apps.length) admin.initializeApp();
  try { return await runProviderRosterDryRun({ db: admin.firestore(), FieldValue, caller }); }
  catch (_) { throw new HttpsError('internal', 'PROVIDER_ROSTER_DRY_RUN_FAILED'); }
});
