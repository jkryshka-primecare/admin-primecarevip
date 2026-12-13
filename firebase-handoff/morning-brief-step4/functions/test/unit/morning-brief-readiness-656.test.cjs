// Step 4 readiness: all records are fabricated; no live service or secret access.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const B = require('../../core/services/ops/morningBrief');
const P = require('../../core/services/ops/providerBriefs');
const R = require('../../core/services/ops/providerRoster');
const Q = require('../../core/services/ops/elationRefillQueue');
const Dry = require('../../core/services/ops/providerRosterDryRun');
const Ops = require('../../core/services/ops/opsRecords');
const Sender = require('../../core/services/gmail/infoSender');
const NOW = Date.parse('2026-12-14T10:00:00Z'); const A = '100000000001';
const FV = { serverTimestamp: () => 'fake-time' };
const both = { MORNING_BRIEF_ENABLED: 'true', PROVIDER_BRIEFS_ENABLED: 'true' };
const physician = { id: 901, is_active: true, first_name: 'Jane', last_name: 'Provider Example', email: 'fake-provider-a@primecarevip.com' };
const roster = R.providerRoster([physician]);
function dbFixture(records = {}) {
  const docs = new Map([['ops_health/ringcentralSync', { lastSuccessAtMs: NOW }], ['ops_health/mailSync', { lastSuccessAtMs: NOW }]]);
  const auditOps = []; let lock = Promise.resolve(); let failAudit = false;
  const ref = (p) => ({ path: p, get: async () => ({ exists: docs.has(p), data: () => docs.get(p) }),
    create: async (v) => { if (docs.has(p)) throw Object.assign(new Error('exists'), { code: 6 }); if (failAudit && p.startsWith('ops_audit_log')) throw new Error('fake-denied'); docs.set(p, v); },
    set: async (v) => { if (p.startsWith('ops_audit_log')) throw new Error('audit update forbidden'); docs.set(p, { ...docs.get(p), ...v }); },
  });
  return { docs, auditOps, failAudit: () => { failAudit = true; }, doc: ref,
    collection: (name) => { let field, value; const q = { where: (f, _, v) => { field = f; value = v; return q; }, get: async () => {
      if (records[name] === 'fail') throw new Error('fake read failure');
      return { docs: (records[name] || []).filter((r) => !field || r[field] >= value).map((r) => ({ data: () => r })) };
    } }; return q; },
    runTransaction: async (fn) => { let release; const prior = lock; lock = new Promise((r) => { release = r; }); await prior; const writes = [];
      try { const result = await fn({ get: (r) => r.get(), create: (r,v) => { if (docs.has(r.path) || failAudit && r.path.startsWith('ops_audit_log')) throw new Error('fake-denied'); writes.push([r.path,v]); if (r.path.startsWith('ops_audit_log')) auditOps.push('create'); },
        set: (r,v) => { if (r.path.startsWith('ops_audit_log')) throw new Error('audit update forbidden'); writes.push([r.path,{ ...docs.get(r.path), ...v }]); } });
        for (const [p,v] of writes) docs.set(p,v); return result;
      } finally { release(); }
    },
  };
}
function inputs(db) {
  db.docs.set('ops_elation_queues/refills', { generatedAtMs: NOW, providers: { 901: { providerId: '901', name: 'Jane Provider Example', counts: { pending: 1 }, items: [{ chartId: A, assignedBy: 'prescriber' }] } } });
}
const chart = async () => ({ id: A, first_name: 'Jane', last_name: 'Member Example', primary_physician: 901 });
function options(db, overrides = {}) { return { db, FieldValue: FV, writeBrief: Ops.writeBrief, sender: { send: async () => ({ id: 'fake-info' }) }, nowMs: NOW, env: both,
  getChart: chart, getProviderRoster: async () => R.inspectProviderRoster([physician]), providerSender: { send: async () => {} }, ...overrides }; }
function audits(db) { return [...db.docs.entries()].filter(([p]) => p.startsWith('ops_audit_log')).map(([,v]) => v); }
function scheduleOptions(filename) {
  let captured; const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../', filename), 'utf8'), { module, process: { env: {} }, Date, Error,
    require: (id) => id === 'firebase-functions/v2/scheduler' ? { onSchedule: (options) => { captured = options; return () => {}; } } : {} });
  return captured;
}
test('both scheduled functions bind Elation secrets, without secret values', () => {
  for (const filename of ['morningBriefTick.js', 'elationQueuesSync.js']) {
    const opts = scheduleOptions(filename);
    assert.deepEqual(Array.from(opts.secrets), ['ELATION_CLIENT_ID', 'ELATION_CLIENT_SECRET']);
    assert.equal(opts.timeoutSeconds, 540);
  }
});
test('shared active rule rejects false, missing and non-boolean activity on both paths', () => {
  for (const value of [true, false, undefined, 'true', 1]) {
    const p = { ...physician, is_active: value };
    assert.equal(Q.activeProviders([p]).size, value === true ? 1 : 0);
    assert.equal(R.providerRoster([p]).length, value === true ? 1 : 0);
  }
});
test('roster inspection counts each excluded row once, including ambiguous IDs/addresses', () => {
  const rows = [physician,
    { ...physician, id: 902, email: 'fake-provider-inactive@primecarevip.com', is_active: false },
    { ...physician, id: 903, email: 'fake-provider-unknown@primecarevip.com', is_active: undefined },
    { ...physician, id: 904, email: 'provider@example.invalid' },
    { ...physician, id: 905, email: 'fake-provider-duplicate@primecarevip.com' },
    { ...physician, id: 906, email: 'fake-provider-duplicate@primecarevip.com' },
    { ...physician, id: 907, email: 'fake-provider-id-a@primecarevip.com' },
    { ...physician, id: 907, email: 'fake-provider-id-b@primecarevip.com' }];
  const report = R.inspectProviderRoster(rows);
  assert.equal(report.counts.included, 1);
  assert.deepEqual(report.counts.excluded, { inactive: 1, activity_unknown: 1, calendar: 0, invalid_id: 0, non_practice_address: 1, duplicate_address: 2, duplicate_id: 2 });
});
test('dry run requires admin before audit/read and returns counts only', async () => {
  for (const caller of [null, { uid: 'fake-staff', role: 'staff' }, { uid: 'fake-clinical', role: 'clinical' }]) {
    let reads = 0; const db = dbFixture();
    await assert.rejects(Dry.runProviderRosterDryRun({ db, FieldValue: FV, caller, getReport: async () => { reads++; } }), /OPS_PERMISSION_DENIED/);
    assert.equal(reads, 0); assert.equal(audits(db).length, 0);
  }
  for (const role of ['admin', 'super_admin']) {
    const db = dbFixture(); const out = await Dry.runProviderRosterDryRun({ db, FieldValue: FV, caller: { uid: 'fake-admin', role }, getReport: async () => {
      assert.equal(audits(db).length, 1); return R.inspectProviderRoster([physician]);
    } });
    assert.deepEqual(Object.keys(out), ['included', 'excluded']);
    assert.doesNotMatch(JSON.stringify(out), /Jane|@|901|100000000001/);
  }
});
test('dry run audit failure prevents the roster read', async () => {
  const db = dbFixture(); db.failAudit(); let reads = 0;
  await assert.rejects(Dry.runProviderRosterDryRun({ db, FieldValue: FV, caller: { uid: 'fake-admin', role: 'admin' }, getReport: async () => { reads++; } }));
  assert.equal(reads, 0);
});
test('deployed dry-run callable enforces signed-in admin even when auth-enforcement flags are off', async () => {
  let handler; let reads = 0; const module = { exports: {} };
  class HttpsError extends Error { constructor(code, message) { super(message); this.code = code; } }
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../providerRosterDryRun.js'), 'utf8'), { module, exports: module.exports,
    require: (id) => ({ 'firebase-functions/v2/https': { HttpsError, onCall: (_, fn) => { handler = fn; } }, 'firebase-admin': { apps: [], initializeApp: () => { reads++; } },
      'firebase-admin/firestore': { FieldValue: FV }, './core/services/ops/providerRosterDryRun': Dry })[id] });
  for (const request of [{}, { auth: { uid: 'fake-staff', token: { role: 'staff' } } }]) await assert.rejects(handler(request), /OPS_/);
  assert.equal(reads, 0);
});
test('missing/stale refill snapshot never claims no unsigned drafts and still sends provider warning', async () => {
  for (const refills of [null, { generatedAtMs: NOW - 61 * 60000, providers: {} }]) {
    const db = dbFixture(); if (refills) db.docs.set('ops_elation_queues/refills', refills);
    const sent = []; await B.runMorningBrief(options(db, { providerSender: { send: async (m) => sent.push(m.text) } }));
    assert.equal(sent.length, 1); assert.match(sent[0], /Refill list unavailable, check Elation/); assert.doesNotMatch(sent[0], /No unsigned drafts/);
  }
});
test('empty verified refill snapshot allows an empty provider skip, no misleading unavailable message', async () => {
  const db = dbFixture(); db.docs.set('ops_elation_queues/refills', { generatedAtMs: NOW, providers: {} });
  let sends = 0; const out = await B.runMorningBrief(options(db, { providerSender: { send: async () => { sends++; } } }));
  assert.equal(sends, 0); assert.equal(out.providerCounts.empty, 1);
});
test('failed/missing source health is labelled unavailable, not nothing outstanding', async () => {
  const db = dbFixture({ ops_calls: 'fail' }); db.docs.delete('ops_health/ringcentralSync'); db.docs.delete('ops_health/mailSync');
  const inp = await B.loadInputs(db, NOW); const b = B.composeBrief({ ...inp, nowMs: NOW });
  assert.match(b.body, /Calls unavailable, check RingCentral/); assert.match(b.body, /Email unavailable, check Gmail/);
  assert.doesNotMatch(b.body, /Nothing outstanding|No unsigned drafts/);
});
test('provider email data is always absent even when a fake source carries a chart link', () => {
  const inp = { window: B.overnightWindow(NOW, null), refills: { generatedAtMs: NOW, providers: {} }, calls: [], texts: [], voicemails: [],
    mail: [{ patientId: A, direction: 'inbound', internalDate: '2026-12-14T08:00:00Z', from: 'Forbidden Email Name <fake@example.invalid>' }] };
  const own = P.providerInputs(inp, { names: new Map([[A, 'Jane Member Example']]), chartPcps: new Map([[A, '901']]) }, roster[0], NOW);
  assert.equal(own.mail.length, 0); assert.equal(own.itemCount, 0);
  const b = B.composeBrief({ ...own, nowMs: NOW, audience: 'provider' });
  assert.match(b.body, /Unreplied emails are listed in the info@ brief only\./); assert.doesNotMatch(b.body, /Forbidden Email|INFO@ EMAIL/);
});
test('chart lookup parallelism is capped at five', async () => {
  let concurrent = 0; let max = 0;
  const inp = { calls: Array.from({ length: 12 }, (_, i) => ({ patientId: String(100000000001 + i) })), texts: [], voicemails: [] };
  const result = await B.loadChartNames(inp, async (p) => { concurrent++; max = Math.max(max, concurrent); await new Promise((r) => setImmediate(r)); concurrent--;
    return { id: /patients\/(\d+)/.exec(p)[1], first_name: 'Jane', last_name: 'Example' }; });
  assert.equal(max, 5); assert.equal(result.names.size, 12);
});
test('global chart deadline stops new lookups and brief still sends Name unavailable', async () => {
  const db = dbFixture(); inputs(db); const sent = []; let calls = 0;
  await B.runMorningBrief(options(db, { lookupOptions: { deadlineMs: 10 }, getChart: async () => { calls++; return new Promise(() => {}); },
    providerSender: { send: async (m) => sent.push(m.text) } }));
  assert.equal(calls, 1); assert.match(sent[0], /Name unavailable \(chart 100000000001\)/);
  const inp = { calls: Array.from({ length: 12 }, (_, i) => ({ patientId: String(100000000001 + i) })), texts: [], voicemails: [] }; let lookupCalls = 0;
  const result = await B.loadChartNames(inp, async () => { lookupCalls++; return new Promise(() => {}); }, false, { deadlineMs: 10 });
  assert.equal(lookupCalls, 5); assert.equal(result.lookupErrors, 12);
});
test('late chart completion cannot mutate the deadline result', async () => {
  let complete;
  const result = await B.loadChartNames({ calls: [{ patientId: A }], texts: [], voicemails: [] }, () => new Promise((r) => { complete = r; }), false, { deadlineMs: 5 });
  complete({ id: A, first_name: 'Late', last_name: 'Example', primary_physician: 901 }); await new Promise((r) => setImmediate(r));
  assert.equal(result.names.size, 0); assert.equal(result.chartPcps.size, 0);
});
test('info@ sends before provider sends and gets later failures in a separate immutable status brief', async () => {
  const db = dbFixture(); inputs(db); const order = []; const info = [];
  await B.runMorningBrief(options(db, { sender: { send: async (m) => { order.push('info'); info.push(m); } }, providerSender: { send: async () => { order.push('provider'); throw new Error('private fake member details'); } } }));
  assert.deepEqual(order, ['info', 'provider', 'info']);
  assert.match(info[0].text, /Jane Provider Example: pending delivery/); assert.match(info[1].text, /Jane Provider Example: FAILED/);
  assert.doesNotMatch(info[1].text, /private fake|100000000001|Jane Member/);
  const claim = db.docs.get('ops_sync_state/morningBrief_sent_2026-12-14'); assert.equal(db.docs.get(`ops_briefs/${claim.briefId}`).body, info[0].text);
});
test('failed info@ send blocks all providers and holds the claim', async () => {
  const db = dbFixture(); inputs(db); let providers = 0;
  await assert.rejects(B.runMorningBrief(options(db, { sender: { send: async () => { throw new Error('fake'); } }, providerSender: { send: async () => { providers++; } } })), /BRIEF_SEND_FAILED/);
  assert.equal(providers, 0); assert.equal(db.docs.get('ops_sync_state/morningBrief_sent_2026-12-14').status, 'failed');
});
test('provider sends require both exact-true flags at orchestration and transport', async () => {
  for (const env of [{}, { PROVIDER_BRIEFS_ENABLED: 'true' }, { MORNING_BRIEF_ENABLED: 'false', PROVIDER_BRIEFS_ENABLED: 'true' }, { MORNING_BRIEF_ENABLED: 'true' }]) {
    let calls = 0;
    const out = await P.runProviderBriefs({ env, getRoster: async () => { calls++; }, db: null }); assert.equal(out.off, true);
    const sender = Sender.createProviderSender({ env, getRoster: async () => { calls++; }, fetchImpl: async () => { calls++; } });
    await assert.rejects(sender.send({ to: [physician.email], staffId: '901' }), /PROVIDER_BRIEFS_OFF/); assert.equal(calls, 0);
  }
});
test('same-day/concurrent info invocations cannot overwrite winning emailed content', async () => {
  const db = dbFixture(); inputs(db); const sent = [];
  const opts = options(db, { env: { MORNING_BRIEF_ENABLED: 'true' }, sender: { send: async (m) => sent.push(m.text) } });
  await Promise.all([B.runMorningBrief(opts), B.runMorningBrief(opts)]); assert.equal(sent.length, 1);
  const claim = db.docs.get('ops_sync_state/morningBrief_sent_2026-12-14'); const original = db.docs.get(`ops_briefs/${claim.briefId}`).body;
  db.docs.set('ops_elation_queues/refills', { generatedAtMs: NOW, providers: {} }); await B.runMorningBrief(opts);
  assert.equal(db.docs.get(`ops_briefs/${claim.briefId}`).body, original); assert.equal(sent.length, 1);
});
test('pending/sent/failed audits append new entries and never update old ones', async () => {
  const db = dbFixture(); inputs(db);
  await B.runMorningBrief(options(db, { providerSender: { send: async () => { throw new Error('fake'); } } }));
  assert.equal(audits(db).length, 6);
  for (const recipient of [null, '901']) {
    const entries = audits(db).filter((a) => a.recipientStaffId === recipient);
    assert.ok(entries.some((a) => a.status === 'pending')); assert.ok(entries.some((a) => a.status === (recipient ? 'failed' : 'sent')));
  }
  assert.ok(db.auditOps.every((op) => op === 'create'));
  assert.doesNotMatch(JSON.stringify(audits(db)), /Jane|@|100000000001/);
});
test('info@ lists excluded providers by staff name and reason, never staff IDs', async () => {
  const db = dbFixture(); inputs(db); const sent = [];
  await B.runMorningBrief(options(db, { getProviderRoster: async () => R.inspectProviderRoster([physician, { ...physician, id: 902, is_active: false, first_name: 'Inactive', email: 'fake-provider-inactive@primecarevip.com' }]),
    sender: { send: async (m) => sent.push(m.text) } }));
  assert.match(sent[0], /Inactive Provider Example: excluded \(inactive\)/); assert.doesNotMatch(sent[0], /Provider staff 902/);
});
test('deployment reads repository variables, defaults all three flags to false and never writes repository settings', () => {
  const workflow = fs.readFileSync(path.resolve(__dirname, '../../../.github/workflows/deploy-production.yml'), 'utf8');
  for (const key of ['MORNING_BRIEF_ENABLED', 'PROVIDER_BRIEFS_ENABLED', 'ELATION_QUEUES_ENABLED']) assert.ok(workflow.includes(`${key}: \${{ vars.${key} || 'false' }}`));
  const script = workflow.slice(workflow.indexOf('          for flag in MORNING_BRIEF_ENABLED'), workflow.indexOf('          echo "ELATION_READ_ALLOWLIST'));
  const body = script.split('\n').map((l) => l.replace(/^          /, '')).join('\n');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-brief-flags-')); fs.mkdirSync(path.join(directory, 'functions'));
  for (const env of [{}, { MORNING_BRIEF_ENABLED: 'false', PROVIDER_BRIEFS_ENABLED: 'garbage', ELATION_QUEUES_ENABLED: '' }]) {
    assert.equal(execFileSync('bash', ['-c', ': > functions/.env.prive-care-vip\n' + body + '\ncat functions/.env.prive-care-vip'], { cwd: directory, env: { PATH: process.env.PATH, ...env }, encoding: 'utf8' }), 'MORNING_BRIEF_ENABLED=false\nPROVIDER_BRIEFS_ENABLED=false\nELATION_QUEUES_ENABLED=false\n');
  }
  fs.rmSync(directory, { recursive: true, force: true });
  assert.doesNotMatch(workflow, /gh variable set|actions\/variables.*(POST|PATCH)/);
});

test('status-summary claim failure cannot fabricate or overwrite a delivery claim', async () => {
  const db = dbFixture(); const original = db.runTransaction; let calls = 0; let sends = 0;
  db.runTransaction = async (fn) => { if (++calls === 1) throw new Error('fake transient claim failure'); return original(fn); };
  await assert.rejects(P.sendProviderSummary({ db, FieldValue: FV, writeBrief: Ops.writeBrief, sender: { send: async () => { sends++; } },
    summary: { results: [{ name: 'Jane Provider Example', status: 'sent' }] }, day: '2026-12-14', nowMs: NOW }), /PROVIDER_SUMMARY_FAILED/);
  assert.equal(calls, 1); assert.equal(sends, 0); assert.equal(audits(db).length, 0);
  assert.equal(db.docs.has('ops_sync_state/morningBrief_status_2026-12-14'), false);
});
