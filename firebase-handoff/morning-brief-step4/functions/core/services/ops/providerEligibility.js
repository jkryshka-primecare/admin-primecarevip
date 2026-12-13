// One fail-closed rule for Elation physician activity, shared by routing and recipients.
// Unknown/missing activity is not evidence of active status. No hard-coded fallback.
const STAFF_ID = /^[0-9]{1,20}$/;
const staffName = (p) => `${p && p.first_name || ''} ${p && p.last_name || ''}`.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 160) || 'Name unavailable';
function providerActivityReason(p) {
  if (!p || p.is_active !== true) return p && p.is_active === false ? 'inactive' : 'activity_unknown';
  if (!STAFF_ID.test(String(p.id || ''))) return 'invalid_id';
  if (/prime care calendar/i.test(staffName(p))) return 'calendar';
  return null;
}
function isActiveProvider(p) { return providerActivityReason(p) === null; }
module.exports = { STAFF_ID, staffName, providerActivityReason, isActiveProvider };
