// Server-read Elation physicians only; unknown activity and ambiguous identities fail closed.
const { STAFF_ID, staffName, providerActivityReason } = require('./providerEligibility');
const ADDRESS = /^[a-z0-9._%+-]+@primecarevip\.com$/;
const REASONS = ['inactive', 'activity_unknown', 'calendar', 'invalid_id', 'non_practice_address', 'duplicate_address', 'duplicate_id'];
function inspectProviderRoster(physicians) {
  if (!Array.isArray(physicians)) throw new Error('PROVIDER_ROSTER_UNAVAILABLE');
  const counts = { included: 0, excluded: Object.fromEntries(REASONS.map((r) => [r, 0])) };
  const rows = physicians.map((p) => ({ p, name: staffName(p), email: String(p && p.email || '').toLowerCase(), staffId: String(p && p.id || '') }));
  // Count identities across ALL rows: an inactive/outside-domain duplicate is still ambiguous.
  const emails = new Map(); const ids = new Map();
  for (const r of rows) {
    if (r.email) emails.set(r.email, (emails.get(r.email) || 0) + 1);
    if (r.staffId) ids.set(r.staffId, (ids.get(r.staffId) || 0) + 1);
  }
  const roster = []; const excluded = [];
  for (const r of rows) {
    const reason = providerActivityReason(r.p) || (!ADDRESS.test(r.email) ? 'non_practice_address' : null) ||
      (ids.get(r.staffId) > 1 ? 'duplicate_id' : null) || (emails.get(r.email) > 1 ? 'duplicate_address' : null);
    if (reason) { counts.excluded[reason] += 1; excluded.push({ name: r.name, reason }); continue; }
    roster.push({ staffId: r.staffId, physicianId: r.staffId, email: r.email, name: r.name, kind: 'provider', active: true });
  }
  counts.included = roster.length;
  return { roster, excluded, counts };
}
function providerRoster(physicians) { return inspectProviderRoster(physicians).roster; }
async function loadProviderRosterReport(getAll = require('../elation/client').elationGetAll) {
  return inspectProviderRoster(await getAll('/physicians/', { limit: 100 }, 50));
}
async function loadProviderRoster(getAll) { return (await loadProviderRosterReport(getAll)).roster; }
function assertProviderRecipient(to, staffId, roster) {
  if (!Array.isArray(to) || to.length !== 1 || typeof to[0] !== 'string' || !ADDRESS.test(to[0].toLowerCase())) throw new Error('PROVIDER_RECIPIENT_NOT_ALLOWED');
  const matches = (roster || []).filter((p) => p.kind === 'provider' && p.active === true && p.email === to[0].toLowerCase());
  if (matches.length !== 1 || matches[0].staffId !== staffId || !STAFF_ID.test(staffId)) throw new Error('PROVIDER_RECIPIENT_NOT_ALLOWED');
  return matches[0];
}
module.exports = { providerRoster, inspectProviderRoster, loadProviderRoster, loadProviderRosterReport, assertProviderRecipient };
