// functions/core/services/elation/client.js
// #212 — Shared Elation API client for patient-facing read CFs (Path B).
//   - OAuth2 client_credentials token cache. Trusts the LIVE expires_in
//     (~3600s observed 2026-06-30; the 10h in EXTERNAL-API-REFERENCES.md is
//     stale — corrected at session end). Refreshes ~60s before expiry.
//   - GET wrapper: one 401-refresh retry + one 429/5xx backoff retry.
//   - Elation failures throw a typed error (.elationStatus/.reason); callers
//     surface them as 502 so an upstream problem never looks like caller-auth.
// PRODUCTION creds only. Practice creds never leave the backend.
// Secrets: ELATION_CLIENT_ID, ELATION_CLIENT_SECRET (bound via runWith).

const { Readable } = require('node:stream');

const ELATION_BASE = 'https://app.elationemr.com/api/2.0';
const TOKEN_URL = ELATION_BASE + '/oauth2/token/';
const REFRESH_SKEW_MS = 60 * 1000;
// Per-attempt HTTP timeout. Env-configurable (#: heavy list-reports calls were being
// preempted at 10s by this AbortController, well inside the runner's 90s withDeadline,
// so every retry hard-failed with ELATION_TIMEOUT). Default unchanged at 10s.
const REQUEST_TIMEOUT_MS = Number(process.env.ELATION_CLIENT_TIMEOUT_MS || 10000);

let _token = null; // { accessToken, expiresAtMs } — warm-instance cache

function elationError(status, reason) {
  const e = new Error('Elation request failed (' + status + ')');
  e.elationStatus = status;
  e.reason = reason;
  return e;
}

function reasonForStatus(status) {
  if (status === 400) return 'ELATION_BAD_REQUEST';
  if (status === 401) return 'ELATION_AUTH_FAILED';
  if (status === 403) return 'ELATION_SCOPE_DENIED';
  if (status === 404) return 'ELATION_NOT_FOUND';
  if (status === 429) return 'ELATION_RATE_LIMITED';
  return 'ELATION_ERROR';
}

async function fetchJsonWithTimeout(url, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    // Read body within the same timeout window. 204/empty -> {}.
    let json = {};
    const text = await res.text();
    if (text) {
      try { json = JSON.parse(text); }
      catch (e) { throw elationError(res.status || 0, 'ELATION_BAD_RESPONSE'); }
    }
    return { ok: res.ok, status: res.status, json };
  } catch (err) {
    if (err && err.elationStatus !== undefined) throw err;
    if (err && err.name === 'AbortError') throw elationError(0, 'ELATION_TIMEOUT');
    throw elationError(0, 'ELATION_NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
  }
}

async function fetchBinaryWithTimeout(url, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) {
      try { await res.arrayBuffer(); } catch (e) { /* drain, ignore */ }
      return { ok: false, status: res.status, buffer: null, contentType: null };
    }
    const contentType = res.headers.get('content-type') || 'application/octet-stream';
    const arr = await res.arrayBuffer();
    const buffer = Buffer.from(arr);
    return { ok: true, status: res.status, buffer, contentType };
  } catch (err) {
    if (err && err.name === 'AbortError') throw elationError(0, 'ELATION_TIMEOUT');
    throw elationError(0, 'ELATION_NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
  }
}

// Like fetchJsonWithTimeout, but for WRITES: tolerates a non-JSON error body
// (returns it as a string) instead of throwing, so the caller always sees the
// real HTTP status even when Elation returns an HTML error page.
async function fetchWriteWithTimeout(url, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    let body = null;
    const text = await res.text();
    if (text) {
      try { body = JSON.parse(text); }
      catch (e) { body = text; } // keep raw text on non-JSON (e.g. HTML error page)
    }
    return { ok: res.ok, status: res.status, body };
  } catch (err) {
    if (err && err.name === 'AbortError') throw elationError(0, 'ELATION_TIMEOUT');
    throw elationError(0, 'ELATION_NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
  }
}

async function fetchToken() {
  const clientId = process.env.ELATION_CLIENT_ID;
  const clientSecret = process.env.ELATION_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw elationError(0, 'ELATION_CONFIG_MISSING');
  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: clientId,
    client_secret: clientSecret,
    scope: 'apiv2',
  });
  let r = await fetchJsonWithTimeout(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (r.status === 429 || r.status >= 500) {
    await new Promise((res) => setTimeout(res, 750));
    r = await fetchJsonWithTimeout(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
  }
  if (!r.ok) throw elationError(r.status, reasonForStatus(r.status));
  const json = r.json;
  if (!json || !json.access_token) throw elationError(r.status || 0, 'ELATION_BAD_RESPONSE');
  const expiresInMs = (Number(json.expires_in) || 3600) * 1000;
  _token = { accessToken: json.access_token, expiresAtMs: Date.now() + expiresInMs };
  return _token.accessToken;
}

async function getAccessToken() {
  if (_token && Date.now() < _token.expiresAtMs - REFRESH_SKEW_MS) return _token.accessToken;
  return fetchToken();
}

async function getOnce(url, token) {
  return fetchJsonWithTimeout(url, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' } });
}

// #387 — getOnce can THROW status-0 ELATION_NETWORK_ERROR (dropped conn / timeout)
// from fetchJsonWithTimeout before any status is returned, so the 429/5xx retry
// below never applies. One bounded retry on a thrown network error, same 750ms
// backoff as the status-based retry. Re-throws if the retry also fails.
async function getOnceWithNetworkRetry(url, token) {
  try {
    return await getOnce(url, token);
  } catch (err) {
    if (err && err.elationStatus === 0) {
      await new Promise((res) => setTimeout(res, 750));
      return await getOnce(url, token);
    }
    throw err;
  }
}

async function rawGet(url) {
  let token = await getAccessToken();
  let r = await getOnceWithNetworkRetry(url, token);
  if (r.status === 401) { _token = null; token = await getAccessToken(); r = await getOnce(url, token); }
  if (r.status === 429 || r.status >= 500) { await new Promise((res) => setTimeout(res, 750)); r = await getOnce(url, token); }
  if (!r.ok) throw elationError(r.status, reasonForStatus(r.status));
  return r.json;
}

async function getBinaryOnce(url, token) {
  return fetchBinaryWithTimeout(url, { headers: { Authorization: 'Bearer ' + token } });
}

// Fetch a Bearer-gated binary artifact (lab PDF / image) from Elation.
// Returns { buffer, contentType, status }. Size is buffer.byteLength — the
// content-length header undercounts binary bodies (confirmed live 816).
// `path` is absolute-from-BASE and may include a query string,
// e.g. '/reports/<id>/printable' or '/reports/<id>/images?image_id=<id>&size=print'.
// #387 — same status-0 network-throw gap as getOnceWithNetworkRetry, for the
// binary artifact path. fetchBinaryWithTimeout throws elationStatus===0 before
// any status is returned, so getBinary's 429/5xx retry never applied. One
// bounded 750ms-backoff retry on a thrown network error, then re-throw.
async function getBinaryOnceWithNetworkRetry(url, token) {
  try {
    return await getBinaryOnce(url, token);
  } catch (err) {
    if (err && err.elationStatus === 0) {
      await new Promise((res) => setTimeout(res, 750));
      return await getBinaryOnce(url, token);
    }
    throw err;
  }
}

/**
 * D-318 — STREAMING artifact fetch. Returns the response body as a Node
 * Readable so the caller can pipe it straight into Storage. Nothing is
 * buffered here: peak memory is the stream's high-water mark, not the object
 * size. `getBinary` (whole-buffer) stays for small/legacy callers.
 *
 * The caller MUST call release() (or abort()) exactly once when finished, or
 * the abort timer stays armed for the rest of the invocation.
 *
 * @returns {Promise<{status:number, contentType:string, body:import('node:stream').Readable,
 *                    release:()=>void, abort:()=>void}>}
 */
async function getBinaryStream(path, options) {
  const opts = options || {};
  const timeoutMs = Math.max(1000, Number(opts.timeoutMs) || REQUEST_TIMEOUT_MS);
  const url = ELATION_BASE + path;

  const open = async (token) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res;
    try {
      res = await fetch(url, {
        headers: { Authorization: 'Bearer ' + token },
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      if (err && err.name === 'AbortError') throw elationError(0, 'ELATION_TIMEOUT');
      throw elationError(0, 'ELATION_NETWORK_ERROR');
    }
    return { res, controller, timer };
  };

  let token = await getAccessToken();
  let { res, controller, timer } = await open(token);

  // One 401 refresh retry, mirroring getBinary. The first body is drained and
  // discarded (a 401 body is a few bytes of JSON, never an artifact).
  if (res.status === 401) {
    clearTimeout(timer);
    try { await res.arrayBuffer(); } catch (_) { /* drain, ignore */ }
    _token = null;
    token = await getAccessToken();
    ({ res, controller, timer } = await open(token));
  }

  if (!res.ok || !res.body) {
    clearTimeout(timer);
    try { await res.arrayBuffer(); } catch (_) { /* drain, ignore */ }
    throw elationError(res.status || 0, reasonForStatus(res.status));
  }

  return {
    status: res.status,
    contentType: res.headers.get('content-type') || 'application/octet-stream',
    body: Readable.fromWeb(res.body),
    release() { clearTimeout(timer); },
    abort() {
      clearTimeout(timer);
      try { controller.abort(); } catch (_) { /* already gone */ }
    },
  };
}

async function getBinary(path) {
  const url = ELATION_BASE + path;
  let token = await getAccessToken();
  let r = await getBinaryOnceWithNetworkRetry(url, token);
  if (r.status === 401) { _token = null; token = await getAccessToken(); r = await getBinaryOnce(url, token); }
  if (r.status === 429 || r.status >= 500) { await new Promise((res) => setTimeout(res, 750)); r = await getBinaryOnce(url, token); }
  if (!r.ok) throw elationError(r.status, reasonForStatus(r.status));
  return { buffer: r.buffer, contentType: r.contentType, status: r.status };
}

async function elationGet(path, query) {
  const qs = new URLSearchParams(query || {}).toString();
  return rawGet(ELATION_BASE + path + (qs ? ('?' + qs) : ''));
}

// Cursor-paged list endpoints return { count, next, previous, results[] }.
// Follow `next` (absolute URL) up to maxPages (default 20).
async function elationGetAll(path, query, maxPages) {
  const cap = maxPages || 20;
  let out = [];
  let pages = 0;
  let json = await elationGet(path, query);
  while (true) {
    const isEnvelope = json && typeof json === 'object' && Array.isArray(json.results);
    if (!Array.isArray(json) && !isEnvelope) {
      throw elationError(200, 'ELATION_BAD_RESPONSE');
    }
    const results = Array.isArray(json) ? json : json.results;
    out = out.concat(results);
    pages += 1;
    const next = Array.isArray(json) ? null : (json.next || null);
    if (!next) break;
    if (pages >= cap) {
      throw elationError(0, 'ELATION_PARTIAL_RESULTS');
    }
    if (!String(next).startsWith(ELATION_BASE)) {
      throw elationError(0, 'ELATION_BAD_CURSOR');
    }
    json = await rawGet(next);
  }
  return out;
}

// #236 — first Elation WRITE primitive (decisions 1C/2C/3B). Generic; reused by
// all future writes, not subscription-specific.
//  - `path` is absolute-from-base; include any trailing slash Elation requires
//    (e.g. '/app/subscriptions/').
//  - `opts.base` overrides the host for this one call; defaults to ELATION_BASE.
//    The token is ALWAYS minted at ELATION_BASE and reused — a 401 against a
//    non-default base is itself the finding that tokens are host-scoped.
//  - Returns { status, body } for ANY completed HTTP response (2xx/4xx/5xx) after
//    one 401-refresh retry and one 429/5xx backoff retry. Does NOT throw on HTTP
//    error status; the caller interprets it (201 created / 409 exists /
//    403 scope-denied / 401 auth). Only network/timeout/config errors throw.
//  - Never logs the body; the caller decides what is safe to log.
async function elationPost(path, body, opts) {
  const base = (opts && opts.base) || ELATION_BASE;
  const url = base + path;
  const payload = JSON.stringify(body || {});
  const doPost = (token) => fetchWriteWithTimeout(url, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: payload,
  });
  let token = await getAccessToken();
  let r = await doPost(token);
  if (r.status === 401) { _token = null; token = await getAccessToken(); r = await doPost(token); }
  if (r.status === 429 || r.status >= 500) { await new Promise((res) => setTimeout(res, 750)); r = await doPost(token); }
  return { status: r.status, body: r.body };
}

module.exports = { elationGet, elationGetAll, getBinary, getBinaryStream, elationPost, ELATION_BASE };
