// functions/core/services/gmail/infoSender.js
// #656 — SEND-ONLY Gmail client for ops briefs. Separate from the read-only client.
//
// The Workspace grant (gmail.send) is domain-wide, so Google would let the runtime SA send
// as ANY primecarevip.com user. This module is the only limit, and it is hard-coded:
//   - the sender is always info@primecarevip.com (impersonated mailbox and From header);
//   - recipients are the code-only TRIAL_RECIPIENTS = [info@]; callers cannot override them.
// Never used for member mail.

const SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
const SENDER = 'info@primecarevip.com';
const TRIAL_RECIPIENTS = Object.freeze(['info@primecarevip.com']);
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GMAIL = 'https://gmail.googleapis.com/gmail/v1';
const META = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default';
const ADDR_RE = /^[a-z0-9._%+-]+@primecarevip\.com$/;

function fail(reason, extra) { const e = new Error(reason); e.reason = reason; Object.assign(e, extra || {}); return e; }

/** Throws unless every recipient is a practice address in the allowlist. */
function assertRecipients(to) {
  if (!Array.isArray(to) || !to.length || to.length > 10) throw fail('SEND_BAD_RECIPIENTS');
  const ok = new Set(TRIAL_RECIPIENTS.map((a) => String(a).toLowerCase()));
  for (const a of to) {
    const x = String(a || '').toLowerCase();
    if (!ADDR_RE.test(x) || !ok.has(x)) throw fail('SEND_RECIPIENT_NOT_ALLOWED');
  }
}

function encodeHeader(s) {
  const v = String(s || '').replace(/[\r\n]+/g, ' ');
  return /^[\x20-\x7e]*$/.test(v) ? v : `=?UTF-8?B?${Buffer.from(v, 'utf8').toString('base64')}?=`;
}

/** Plain-text RFC 2822 message, base64url. Header injection stripped. */
function buildRaw({ to, subject, text }) {
  const msg = [
    `From: Prime Care VIP <${SENDER}>`,
    `To: ${to.join(', ')}`,
    `Subject: ${encodeHeader(subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(String(text || ''), 'utf8').toString('base64').replace(/(.{76})/g, '$1\r\n'),
  ].join('\r\n');
  return Buffer.from(msg, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function createTransport({ fetchImpl = fetch, nowMs = () => Date.now(), timeoutMs = 30_000 } = {}) {
  let cached = null;
  async function token(signal) {
    if (cached && cached.exp - 60_000 > nowMs()) return cached.token;
    const meta = (p) => fetchImpl(`${META}/${p}`, { signal, headers: { 'Metadata-Flavor': 'Google' } });
    const er = await meta('email'); if (!er.ok) throw fail('GMAIL_RUNTIME_EMAIL');
    const sa = (await er.text()).trim();
    const tr = await meta('token'); if (!tr.ok) throw fail('GMAIL_RUNTIME_TOKEN');
    const rt = (await tr.json()).access_token;
    const iat = Math.floor(nowMs() / 1000);
    const payload = JSON.stringify({ iss: sa, sub: SENDER, scope: SEND_SCOPE, aud: TOKEN_URL, iat, exp: iat + 3600 });
    const sign = await fetchImpl(`https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${encodeURIComponent(sa)}:signJwt`, {
      method: 'POST', signal, headers: { Authorization: `Bearer ${rt}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ payload }),
    });
    if (!sign.ok) throw fail('GMAIL_SIGN_DENIED', { status: sign.status });
    const { signedJwt } = await sign.json();
    const tok = await fetchImpl(TOKEN_URL, {
      method: 'POST', signal, headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: signedJwt }).toString(),
    });
    if (!tok.ok) throw fail('GMAIL_SEND_DELEGATION_DENIED', { status: tok.status });
    const j = await tok.json();
    cached = { token: j.access_token, exp: nowMs() + (Number(j.expires_in) || 3600) * 1000 };
    return cached.token;
  }
  async function send({ to, subject, text }) {
    const controller = new AbortController();
    const signal = controller.signal;
    let timer;
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => { controller.abort(); reject(fail('GMAIL_SEND_TIMEOUT')); }, timeoutMs);
    });
    try {
      return await Promise.race([deadline, (async () => {
        const raw = buildRaw({ to, subject, text });
        const accessToken = await token(signal);
        const r = await fetchImpl(`${GMAIL}/users/${encodeURIComponent(SENDER)}/messages/send`, {
          method: 'POST', signal, headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ raw }),
        });
        if (!r.ok) throw fail('GMAIL_SEND_FAILED', { status: r.status });
        const j = await r.json();
        return { id: j.id || null };
      })()]);
    } catch (e) {
      throw fail(signal.aborted ? 'GMAIL_SEND_TIMEOUT' : 'GMAIL_SEND_FAILED');
    } finally { clearTimeout(timer); }
  }

  return { send };
}

// The transport is private. Each exported sender must validate before acquiring any Google token.
function createInfoSender(options = {}) {
  const transport = createTransport(options);
  return { send: async (message) => { assertRecipients(message.to); return transport.send(message); } };
}
function createProviderSender({ getRoster = require('../ops/providerRoster').loadProviderRoster, env = process.env, ...options } = {}) {
  const transport = createTransport(options);
  return { send: async (message) => {
    if (env.MORNING_BRIEF_ENABLED !== 'true' || env.PROVIDER_BRIEFS_ENABLED !== 'true') throw fail('PROVIDER_BRIEFS_OFF');
    const { assertProviderRecipient } = require('../ops/providerRoster');
    assertProviderRecipient(message.to, message.staffId, await getRoster());
    return transport.send(message);
  } };
}
module.exports = { createInfoSender, createProviderSender, assertRecipients, buildRaw, SENDER, TRIAL_RECIPIENTS, SEND_SCOPE };
