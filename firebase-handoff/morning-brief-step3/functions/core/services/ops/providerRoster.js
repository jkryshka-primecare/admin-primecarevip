// #656 step 3 — Elation's active physician staff roster is the recipient source.
// IDs are Elation staff/physician IDs, never patient IDs, email identities or Firebase UIDs.
// No hard-coded recipients, environment-supplied list or member email matching.
const ADDRESS = /^[a-z0-9._%+-]+@primecarevip\.com$/;
const STAFF_ID = /^[0-9]{1,20}$/;

function providerRoster(physicians) {
  const candidates = [];
  for (const p of physicians || []) {
    if (!p || p.is_active !== true || !STAFF_ID.test(String(p.id || ''))) continue;
    const name = `${p.first_name || ''} ${p.last_name || ''}`.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 160);
    if (/prime care calendar/i.test(name)) continue;
    const email = String(p.email || '').toLowerCase();
    if (!ADDRESS.test(email)) continue;
    candidates.push({ staffId: String(p.id), physicianId: String(p.id), email, name, kind: 'provider', active: true });
  }
  // Shared addresses/duplicate identities are not safe targets for a member-specific brief.
  const emails = new Map(); const ids = new Map();
  for (const p of candidates) { emails.set(p.email, (emails.get(p.email) || 0) + 1); ids.set(p.staffId, (ids.get(p.staffId) || 0) + 1); }
  return candidates.filter((p) => emails.get(p.email) === 1 && ids.get(p.staffId) === 1);
}
async function loadProviderRoster(getAll = require('../elation/client').elationGetAll) {
  return providerRoster(await getAll('/physicians/', { limit: 100 }, 50));
}
function assertProviderRecipient(to, staffId, roster) {
  if (!Array.isArray(to) || to.length !== 1 || typeof to[0] !== 'string' || !ADDRESS.test(to[0].toLowerCase())) throw new Error('PROVIDER_RECIPIENT_NOT_ALLOWED');
  const email = to[0].toLowerCase();
  const matches = (roster || []).filter((p) => p.kind === 'provider' && p.active === true && p.email === email);
  if (matches.length !== 1 || matches[0].staffId !== staffId || !STAFF_ID.test(staffId)) throw new Error('PROVIDER_RECIPIENT_NOT_ALLOWED');
  return matches[0];
}
module.exports = { providerRoster, loadProviderRoster, assertProviderRecipient };
