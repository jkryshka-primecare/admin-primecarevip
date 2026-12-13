// functions/core/services/ops/mailSync.js
// #645 — info@/care@ mail -> Firestore ops_mail (read-only, admin-read).
//
// Resume: per-mailbox Gmail historyId. First run (or expired history -> 404) does a
// bounded full sync of the last FIRST_RUN_LOOKBACK. A failed mailbox never advances
// its historyId; the run is recorded failed before rethrowing.
// Member link: patientId is NEVER derived from an email address (project rule). It
// stays null here; linking is a later staff/triage step by patient ID.
// Saved: headers needed for triage, labels, snippet, plain-text body (capped),
// attachment COUNT only. No attachment bytes or file names.

const STATE_DOC = 'ops_sync_state/mail';
const FIRST_RUN_QUERY = 'newer_than:1d';
const MAX_MESSAGES_PER_MAILBOX = 300;
const BODY_CAP = 20000;
const HEADERS = ['From', 'To', 'Cc', 'Subject', 'Date', 'Message-ID', 'Delivered-To'];

// #654 — care@ is a Google Group, not a mailbox: impersonating it always fails
// (GMAIL_DELEGATION_DENIED). info@ is a group member and receives every care@
// message, so care@ mail is copied through info@ and tagged with viaGroups.
const DEFAULT_MAILBOXES = ['info@primecarevip.com'];
const GROUP_ADDRESSES = ['care@primecarevip.com'];

/** Mailboxes to impersonate. Practice domain only; group addresses are never impersonated. */
function selectMailboxes(raw) {
  const list = String(raw || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const chosen = (list.length ? list : DEFAULT_MAILBOXES)
    .filter((m) => /^[a-z0-9._%+-]+@primecarevip\.com$/.test(m))
    .filter((m) => !GROUP_ADDRESSES.includes(m));
  return chosen.length ? [...new Set(chosen)] : DEFAULT_MAILBOXES.slice();
}

/** Split an address-list header into bare lowercase addresses. Commas inside quoted
 *  display names or <> are not separators; "Name <a@b>" yields a@b. */
function parseAddresses(value) {
  const out = [];
  let cur = ''; let quoted = false; let angle = false;
  const push = () => {
    const t = cur.trim(); cur = '';
    if (!t) return;
    const m = /<([^<>]*)>\s*$/.exec(t);
    const addr = (m ? m[1] : t.replace(/^.*:/, '').replace(/;$/, '')).trim().toLowerCase();
    if (/^[^\s@<>",;:]+@[^\s@<>",;:]+$/.test(addr)) out.push(addr);
  };
  for (const ch of String(value || '')) {
    if (ch === '"' && !angle) quoted = !quoted;
    else if (ch === '<' && !quoted) angle = true;
    else if (ch === '>' && !quoted) angle = false;
    if (ch === ',' && !quoted && !angle) push(); else cur += ch;
  }
  push();
  return out;
}

/** Group addresses a message was sent to: exact whole-address match (case-insensitive)
 *  against To, Cc and EVERY Delivered-To header. Look-alikes never match. */
function groupsAddressed(h, deliveredTo = []) {
  const addrs = new Set([h.To, h.Cc, ...deliveredTo].flatMap(parseAddresses));
  return GROUP_ADDRESSES.filter((g) => addrs.has(g));
}

function decodeB64Url(s) { return Buffer.from(String(s || '').replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'); }

function walkParts(part, out) {
  if (!part) return out;
  const isAttachment = !!(part.filename && part.filename.length) || !!(part.body && part.body.attachmentId);
  if (isAttachment) out.attachments += 1;
  else if (part.mimeType === 'text/plain' && part.body && part.body.data) out.plain.push(decodeB64Url(part.body.data));
  else if (part.mimeType === 'text/html' && part.body && part.body.data) out.html.push(decodeB64Url(part.body.data));
  for (const p of part.parts || []) walkParts(p, out);
  return out;
}

function htmlToText(h) {
  return h.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>|<\/p>|<\/div>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();
}

/** Map a Gmail format=full message to the stored doc. */
function mapMessage(mailbox, m) {
  const h = {};
  const deliveredTo = [];
  for (const x of (m.payload && m.payload.headers) || []) {
    if (String(x.name).toLowerCase() === 'delivered-to') deliveredTo.push(x.value);
    if (HEADERS.includes(x.name)) h[x.name] = x.value;
  }
  const parts = walkParts(m.payload, { plain: [], html: [], attachments: 0 });
  let body = parts.plain.length ? parts.plain.join('\n') : htmlToText(parts.html.join('\n'));
  const truncated = body.length > BODY_CAP;
  if (truncated) body = body.slice(0, BODY_CAP);
  const labels = Array.isArray(m.labelIds) ? m.labelIds : [];
  return {
    mailbox,
    gmailId: String(m.id),
    threadId: m.threadId ? String(m.threadId) : null,
    internalDate: m.internalDate ? new Date(Number(m.internalDate)).toISOString() : null,
    from: h.From || null,
    to: h.To || null,
    cc: h.Cc || null,
    subject: h.Subject || null,
    messageIdHeader: h['Message-ID'] || null,
    viaGroups: groupsAddressed(h, deliveredTo),
    labels,
    direction: labels.includes('SENT') ? 'outbound' : 'inbound',
    unread: labels.includes('UNREAD'),
    snippet: m.snippet || null,
    body,
    bodyTruncated: truncated,
    attachmentCount: parts.attachments,
    patientId: null,
  };
}

function docId(mailbox, gmailId) { return `${mailbox.replace(/[^a-z0-9]/gi, '_')}_${gmailId}`; }

async function listRecent(gmail, mailbox) {
  const ids = [];
  let pageToken;
  do {
    const j = await gmail.get(mailbox, '/messages', { q: FIRST_RUN_QUERY, maxResults: 100, pageToken });
    for (const m of j.messages || []) ids.push(String(m.id));
    pageToken = j.nextPageToken;
    if (ids.length > MAX_MESSAGES_PER_MAILBOX) { const e = new Error('MAIL_PAGE_CEILING'); e.reason = 'MAIL_PAGE_CEILING'; throw e; }
  } while (pageToken);
  return ids;
}

async function listSince(gmail, mailbox, startHistoryId) {
  const ids = new Set();
  let pageToken; let historyId = startHistoryId;
  do {
    const j = await gmail.get(mailbox, '/history', { startHistoryId, historyTypes: 'messageAdded', maxResults: 100, pageToken });
    for (const h of j.history || []) for (const a of h.messagesAdded || []) if (a.message && a.message.id) ids.add(String(a.message.id));
    if (j.historyId) historyId = String(j.historyId);
    pageToken = j.nextPageToken;
    if (ids.size > MAX_MESSAGES_PER_MAILBOX) { const e = new Error('MAIL_PAGE_CEILING'); e.reason = 'MAIL_PAGE_CEILING'; throw e; }
  } while (pageToken);
  return { ids: [...ids], historyId };
}

/** One pass over all mailboxes. deps: { db, FieldValue, gmail, mailboxes, sleep, paceMs }. */
async function syncMail({ db, FieldValue, gmail, mailboxes, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), paceMs = 150 }) {
  const runRef = db.collection('ops_runs').doc();
  const stats = { routine: 'mailSync', mailboxes: 0, messages: 0, fullResyncs: 0, skippedGone: 0 };
  await runRef.set({ routine: 'mailSync', status: 'running', startedAt: FieldValue.serverTimestamp() });
  const stateRef = db.doc(STATE_DOC);
  try {
    const state = (await stateRef.get()).data() || {};
    const cursors = { ...(state.historyIds || {}) };
    for (const mailbox of mailboxes) {
      let ids; let nextHistory;
      if (cursors[mailbox]) {
        try {
          ({ ids, historyId: nextHistory } = await listSince(gmail, mailbox, cursors[mailbox]));
        } catch (e) {
          if (e.reason !== 'GMAIL_NOT_FOUND') throw e; // expired history -> bounded full resync
          ids = null;
        }
      }
      if (!ids) {
        const profile = await gmail.get(mailbox, '/profile');
        nextHistory = String(profile.historyId);
        ids = await listRecent(gmail, mailbox);
        stats.fullResyncs += 1;
      }
      const writes = [];
      for (const id of ids) {
        if (paceMs) await sleep(paceMs);
        let m;
        try { m = await gmail.get(mailbox, `/messages/${id}`, { format: 'full' }); } catch (e) {
          if (e.reason === 'GMAIL_NOT_FOUND') { stats.skippedGone += 1; continue; }
          throw e;
        }
        writes.push(mapMessage(mailbox, m));
      }
      for (let i = 0; i < writes.length; i += 400) {
        const batch = db.batch();
        for (const w of writes.slice(i, i + 400)) batch.set(db.collection('ops_mail').doc(docId(mailbox, w.gmailId)), { ...w, syncedAt: FieldValue.serverTimestamp() }, { merge: true });
        await batch.commit();
      }
      cursors[mailbox] = nextHistory;
      await stateRef.set({ historyIds: { [mailbox]: nextHistory } }, { merge: true });
      stats.messages += writes.length;
      stats.mailboxes += 1;
    }
    await stateRef.set({ lastRunAt: FieldValue.serverTimestamp(), lastRunStats: stats }, { merge: true });
    await runRef.set({ status: 'ok', finishedAt: FieldValue.serverTimestamp(), stats }, { merge: true });
    return stats;
  } catch (e) {
    await runRef.set({ status: 'failed', finishedAt: FieldValue.serverTimestamp(), stats, error: (e && e.reason) || 'UNEXPECTED' }, { merge: true });
    throw e;
  }
}

module.exports = { STATE_DOC, mapMessage, docId, syncMail, BODY_CAP, DEFAULT_MAILBOXES, GROUP_ADDRESSES, selectMailboxes, parseAddresses };
