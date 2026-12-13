// Admin-only, audited, counts-only roster read. No send dependency and no member reads.
const { isAdminRole } = require('./opsRecords');
const { loadProviderRosterReport } = require('./providerRoster');
const { randomBytes } = require('node:crypto');
async function runProviderRosterDryRun({ db, FieldValue, caller, getReport = loadProviderRosterReport }) {
  if (!caller || typeof caller.uid !== 'string' || !caller.uid || !isAdminRole(caller.role)) throw Object.assign(new Error('OPS_PERMISSION_DENIED'), { reason: 'OPS_PERMISSION_DENIED' });
  const audit = db.doc(`ops_audit_log/roster_${randomBytes(16).toString('hex')}`);
  // Audit BEFORE the external read; denial/failure cannot disclose an unaudited roster.
  await audit.create({ uid: caller.uid, role: caller.role, action: 'provider_roster_dry_run', collection: 'elation_physicians', docIds: [], at: FieldValue.serverTimestamp() });
  const report = await getReport();
  // Construct the response explicitly; never pass through roster names, IDs or addresses.
  return { included: report.counts.included, excluded: { ...report.counts.excluded } };
}
module.exports = { runProviderRosterDryRun };
