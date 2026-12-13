# Roadmap

## Nov 29 — Grok Bot migration (approved plan: .lovable/plan/grok-bot-migration-*.md)
- [x] Phase 0: DEA renewal done by owner Nov 29.
- [x] Grok run times recorded in docs/ops-migration/routine-inventory.md.
- [x] Admin → Automations tab lists all routines with full times.
- [ ] Owner: plain-text instructions, triage protocol text, stale overnight file (last Nov 27).
- [x] Mail sync #645 built: draft PR #646 (off by default, all 16 checks green). Owner: Workspace admin grant + SA Token Creator + Gmail API, then merge and arm.
- [x] Mail sync armed in draft PR #647 (switch + deploy handoff, 76 tests pass). Waits on owner merge + green deploy; then verify first info@/care@ run.
- [x] Dec 2: live health shown in Admin → Automations (reads ops_health). Calls, recordings, transcripts, cleanup OK.
- [x] (Fixed Dec 13: compute SA delegation + care@ read via info@, #654 merged) mail sync failing since Nov 30 (GMAIL_DELEGATION_DENIED, 3,639 runs as of Dec 12; owner fixing via Chrome agent) — recheck Workspace domain-wide delegation client ID + gmail.readonly scope.
- [x] Health check: draft PR #649 (Closes #648) awaiting owner review/merge; then Operations area, first shadowed briefs (3-day shadow each).
- [x] Phase 1 task 4: routine inventory with keep/merge/retire — docs/ops-migration/routine-inventory.md.
- [x] Phase 1 task 5: 3 RingCentral apps saved as Cloud secrets and verified read-only (all sign in as ext 103). App1 + App3: calls, recordings, messages/fax/voicemail, SMS, team chat (identical scopes). App2: account/extension edit (for weekend ring order).
- [x] RingCentral secrets already exist in Google Secret Manager since Sep 23 (Grok's): RINGCENTRAL_CLIENT_ID, _CLIENT_SECRET (v3), _JWT_TOKEN, _FROM_NUMBER, _FROM_EXTENSION, _WEBHOOK_VERIFICATION_TOKEN. Reuse by these names; nothing created Nov 29. Using App1.
- [x] Appspot service account granted read on all six RingCentral secrets (Nov 29).
- [x] Issue #639 created for RingCentral calls/texts → Firestore sync.
- [x] #639 built (calls, texts, voicemail/fax details + call recordings; fax pages deferred): draft PR #640, head 190c350b, all 15 checks green. Awaiting owner review/merge.
- [x] #640 live; 6-year (2,190-day) lifecycle on ops-recordings/ applied; transcription (#642/#643/#644) live Nov 30, first transcripts pending.
- [x] Phase 1 task 6-8: ops records foundation merged as #651 (Dec 12).
- [ ] Routine 1 morning brief (#656): step 1 refill queue #657 merged (off until ELATION_QUEUES_ENABLED); step 2 #658 merged and production deployment succeeded (off until MORNING_BRIEF_ENABLED). Next: arm both, faxes, provider/Shayna emails, mid-morning update, RingCentral DMs as drafts.
- [x] PR #658 revision pushed: head 3f3bdbd4, rebased on main including #659; full chart names without subjects/medications, observed-federal-holiday recaps, bounded report size, fixed info@ recipient and send timeout. 43/43 no-network tests pass; all 18 GitHub workflows green on the exact head. No merge/deploy/flags.
- [x] Morning brief step 3 (#656): #660 merged; current portal main verified as f99b7b0346e510ac97547c6338f4d50d39565402. Owner reports successful deployment; no activation authorized.
- [x] Morning brief step 4 readiness: draft PR #661 on feat/morning-brief-656-step4, head 291b15a6b72066cea3210044e2ceadea920ab4a5 off main f99b7b0. Lainey verified compute runtime secretAccessor on both Elation secrets; 82/82 no-network tests and independent review clean. Includes shared fail-closed activity, audited admin counts-only dry run, source warnings, bounded chart lookups, info@ first, immutable daily briefs, append-only audits and false-default repository-variable wiring. All 18 GitHub workflows passed on the exact head, including ops-records rules and claim-hydration Auth/Firestore emulators. No merge/deploy/activation/IAM/variable changes.
- [ ] Owner release/readiness: review #661, then separately approve merge/deploy; run authenticated live roster dry run to verify production physician activity fields before any activation. Delivery remains untested; all sending/queue switches held.
- [x] Phase 1 task 9 (#653 + lockfile #655 merged; owner to confirm tab live): Operations area (#652): Admin → Operations tab + ops-records function built here; portal opsBridge in draft PR #653. Goes live after owner merges/deploys #653.
- [ ] Phases 2-6 per plan, each routine shadowed 3 days before Grok pause.

## Nov 23 — pipeline A code; discovery B revised design
- [x] Nov23 16:40 UTC: finalize A for owner diff review; B design approved as-is, no pending collection. Investigate paging-truncation loss before B implementation; narrow exact-ID overflow proposal only if real loss is proven. B waits for A merge, then its own issue/branch/PR review. Cynthia remains separate previewed owner-approved bootstrap.
- [x] Workstream A implemented in draft PR #626, head dbc89eb1facee5475fdfe1a501a27df44df42de3. 52 local tests, syntax and hosted allowed-diff pass; full actual hosted claim-hydration/social and all checks green. Diff/evidence delivered. No merge/deploy/arming.
- [ ] BLOCKED ON OWNER ISSUE NUMBER: genuine issue and Closes #N pending (creation denied 403); supplied primecarevip-personal is an account name, not an issue number.
- [x] Workstream B revised design delivered: stable anchor plus cursor hold, no full pending collection justified; paging gaps require reproduced evidence and separate narrow exact-ID retention review. Dry-run bookkeeping explicit; Cynthia separate previewed owner approval. No B code until A merges.
- [x] Workstream B build (#631): draft PR #632 on fix/discovery-cursor-reliability, head 2eb72a45; all 13 checks green incl. full claim-hydration-gate and roster-discovery-test. Awaiting owner review; no merge/deploy/arming.

## Nov 23 — approved Rhodes execution and minor account audit
- [ ] BLOCKED ON AUTHORIZED OWNER WRITER: verified real Prime Care OS super_admin UID and fresh Rhodes DOB/MINOR/version; attempted approved scoped patient+create-only audit atomic batch once, rejected 403 PERMISSION_DENIED. Read-back confirms no patient/audit write. No retry/permission changes.
- [x] Exact-ID manual-list preview: zero Rhodes rows in 12 available reviewed CSVs; before/after identical, bytes unchanged. Repository has no manual cohort CSVs; external inputs not certified.
- [x] Read-only snapshot 2026-11-23T00:12:24.348873Z: 175 minors; one UID-bound account (1189873388814337, DOB2023-07-28), zero live tokens, zero both. 1,625 patients/2,475 tokens scanned; no account/token remediation.
- [x] AUTOSEND/nudge/counter holds untouched; Cynthia and pipeline work unstarted. Report delivered; patient execution remains owner-writer blocked.

## Nov 22 — production status, DOB audit and Rhodes plan
- [x] Read-only fixed-snapshot audit at 2026-11-22T23:59:47.843210Z: all 1,625 patients; DOB_UNKNOWN 0, ADULT 1,450, MINOR 175. No unknown-DOB sample exists; no patient edit or send.
- [x] Proposed exact conditional single-doc Rhodes flag + embedded audit hold, preserving other fields, and exact-ID manual-list exclusion; Claude review and separate execution approval required. No production write/code/list edit.
- [x] Owner reports #624 merged/deployed green and #615/#617/#618/#619 safety arc live; not independently deployment-verified in this request.
- [ ] BLOCKED ON WRITE AUTHORITY: owner approved Rhodes hold + immutable audit on Nov23; current execution credential denied writes. Cynthia/pipeline remain held and unstarted.

## Nov 22 — invite and pre-C1 claim age gate
- [x] Implemented draft portal PR #624 on fix/invite-claim-age-gate, head 35f5f7736ddd1220f7b700747f60439535bfd512, one commit ahead/zero behind main baseline 59caed7d. Universal transactional writer, shared/CLI final-send, manual/C4 fresh pre-reset/pre-revoke and pre-C1 claim gates share #615; C1/C2/security/reset/gates unchanged. Contract, 21 age units and 40 new emulator cases included.
- [x] Read-only live audit: 387 unused/unexpired tokens; zero minor/unknown-DOB/dependent-minor holders at 2026-11-22T22:32:59.711824Z. No revocation needed/executed, patient change or send.
- [x] All 13 hosted checks success on exact head; claim-hydration-gate45079970394 executes real queue/worker/Recovery, C4/rules and 107 lifecycle/reservation/age tests (no-op skipped); social45079970393 real suite passes. Independent review clear; diff/evidence delivered. No merge/deploy/arming.
- [x] Superseded by owner status: #624 merged/deployed green; no retrospective issue number invented or requested in this audit.

## Nov 22 — #619 token reservation
- [x] Implemented PR #623 on fix/claim-token-reservation-619 off main 44b97be0; final head 2172575567f637c499a37d1c8135ead705c67e99. C1/disabled-create/C2 bind+consume/original-only mint; backend-only no-mint/no-password resumes, atomic settled cleanup and uncertain holds. 67 real lifecycle/reservation, 39 C4/rules, 11 hydration, 33 sender/social units and 27 social emulator tests pass. Full hosted hydration45052802082 and social45052801972 SUCCESS with real steps executed and no-op skipped. Review diff/evidence delivered; no merge/deploy/arming.
- [x] Revised backend-only no-mint-on-spent-resume plan; dropped Hub proof/admin-resume surface; verified admin/reissue/C4 shared revoke and script binding callers. Social runtime uses Session.link, preserved. Replay cannot overwrite adopted credentials; uncertain work retains #621 hold. Awaiting Claude review, no code.
- [x] Reviewed portal main 44b97be0 and prepared C1/C2 reservation, revoke, recovery, tests and contract plan for Claude; no implementation until review. Issue body read denied 403; owner-provided scope used.
- [x] Approved separate #619 feature branch, Closes #619 PR and full real-head hosted claim-hydration-gate including lifecycle/reservation coverage; no merge/deploy/arming.

## Nov 21 — PR1 claim/account security #617 + #618
- [x] PR621 follow-up on head 98b4a1c3: reset-start detection + reset-only resume, clean claim losers, awaited soft-deferral drain; production social master=false/default practice=true/five ACTIVE callables. FULL hosted hydration44922627234 and social44922627275 passed; updated full/incremental diffs delivered. No merge/deploy/arming.
- [x] Read-only count: 0 of 1,625 patients have firebaseUid without authUid; no backfill needed. Contract proposes proof-checked patient-ID backfill only if future candidates appear; shared-email manual. No production writes.
- [x] Feature branch from current portal main: exact-UID fail-closed reset, patient-scoped hydration serialization/cleanup, evidence-backed orphan recovery and admin-visible masked reconciliation holds; PR #621, head 1ae33673.
- [x] Preserve UID duality, #615 and #611/#613 gate name/docs-only behavior; 26 real Auth+Firestore tests, historical contract amendment, PR #621 and review diff. Hosted claim-hydration-gate 44920131876 passed on head 1ae33673; sender tests 18/18.
- [x] PR2 #619 implemented after plan approval as PR #623; C2 grant boundary locked, no project-wide logout/post-C2 undo. No merges/deploys/arming authorized.

## Nov 20 — discovery minor exclusion: review only
- [x] Read current portal source, family-model brief, live discovery config/reports/cursor, and the two named chart records; no production mutations or sends.
- [x] Confirm missing discovery age gate and Cynthia's cold-start trailing-edge loss; prepare review plan with tests, contract amendment, and single-record quarantine recommendation.
- [x] Approved implementation published as draft portal PR #615 on fix/discovery-minor-dob-hold-20261120, commit 3a1ea145; eight source/test/documentation files verified. No portal main write, merge, deployment, cleanup, invitations or config changes.
- [x] Discovery units/provisioner regressions, 19 real discovery emulator tests, 39 hydration/C4 emulator tests and 11 hydration units pass; hosted claim-hydration-gate 44648025285 and roster-discovery-test 44648025294 SUCCESS; all 13 Actions runs green, conflict-free draft.
- [ ] GitHub issue creation AND listing denied 403; user correctly notes GitHub assigns number. Draft awaits owner/authorized issue creation so a genuine Closes #N can be added; never invent issue number. Cold-start/cap follow-ups and production quarantine remain separately unapproved.

## Nov 17 — #607 rolling invitation reputation gate
- [x] PR #608 on fix/c4-rolling-reputation-607, commit 942a3b9e: bounce-only tally and latest whole-wave rolling sample reaching 150 sends; immediate-prior settlement and evaluateGate byte-unchanged.
- [x] 39 real Firestore emulator tests pass (9 new runner gate cases); invitation safety, cooldown/batch and hydration regressions pass. Contract amended; all seven published blobs verified. Required claim-hydration-gate 43995671382 and invite-send-safety 43995671375 SUCCESS; conflict-free, one #607-only commit. No merge/deploy/send/config changes.

## Nov 14 — C4 pre-revoke safeguards
- [x] PR #604 (72155eeb): fail-closed suppression before revocation, inviteOne defense retained; 72h configurable recent-live cooldown with literal-force override; contract updated. Nine emulator acceptance + six cooldown boundary tests pass.
- [x] PR #604 claim-hydration-gate run 43621112458 SUCCESS; twelve real emulator client-denial tests plus queue/worker/recovery/drain regressions pass. No main write, merge/deploy/send/arming.
- [x] PR #605 (2c15ba5b), stacked on #604: new_invite subset -> first mint without revoke; historical token/audit guard, current-wave audit evidence, same gates/cap/pacing. Eighteen invitation emulator tests plus twelve hydration-rule tests pass; contract updated.
- [x] PR #605 hosted claim-hydration-gate run 43621346792 SUCCESS; both PR file blobs byte-verified. Owner merges #604 first, then retargets #605/rechecks; no merge/deploy/send/arming performed.
- [x] PR #605 rebased onto main c8dd2422 (squashed #604 tree identical to 72155eeb); single commit 60f5d572, conflict-free, #603-only diff; all 13 checks incl. claim-hydration-gate 43626836455 SUCCESS. Not merged/deployed.

## Nov 12 — Recovery proof and synthetic live claim setup
- [x] Live Recovery enabled/maxPerTick 1; September case complete Nov 11 23:05:56 UTC, clean reports/letters result, queue/pending/eligible zero. Successful ticks Nov 12 00:16, 00:46, 01:16 UTC. Driver ACTIVE v31, Tick ACTIVE v30; scheduler listing alone denied.
- [ ] Test Kieffer chart 816455979040769 verified in Elation with 8 reports and 24 letters (16 deleted), DOB 1980-02-28; existing portal binding/hydration complete. Unclaimed invite BLOCKED: current diagnostic identity cannot inspect Auth or reset/create; no mutations/sends attempted. Needs authorized synthetic-only operator provisioning.
- [x] Report Recovery evidence and precise test-link blocker; wave-one certification still awaits owner-operated live claim verification.

## Nov 11 22:27 — hydration remediation before wave one
- [x] Prepare review-only durable async claim hydration and Hub loading/polling patches; 19 new queue/worker/domain tests PASS and both patch dry-runs PASS. Not applied, emulator/CI/client-denial rules pending; issue create denied 403, no issue or PR claimed.
- [x] Recovery enabled by operator; Nov 12 fresh read/logs confirm September member complete, queue empty and successful 30-minute ticks. No config execution by this agent; no wave approval.
- [x] Refreshed read-only 1036 active / 764 candidates: 500 adult account candidates (497 expired + 3 live), 66 no-account adults held, 195 minors held, 1 age review, 1 adult correction, 1 claimed setup fix; zero suppression exclusions. Across candidates 2 corrections + 1 risky overlap holds. ID-keyed Files outputs validated; no imports/sends.
- [ ] Attribute Nicholas's actual failure using authorized logs/Auth; reissue by patient ID only after activation/recovery fixes are live, then owner-operated claim/read walkthrough.
- [ ] Verify normal claim and forced-deferred Recovery end-to-end in authorized hosted state; cannot certify through mocks or signed-out pages.
- [ ] Audit effective social access and flag-change attribution; recommend restoring master off, without silently changing flags or triggers.
- [x] Fresh read: deploy #697 succeeded 21:36:34 UTC; function metadata and Logging still 403; recovery config missing, standing queue count one; social master/default true, one staff-target doc.
- [x] Recovery operator setting documented: default Firestore config/hydrationRecovery {enabled:true,maxPerTick:1}, not env/secret; no execution. Social source requires signed-in enabled Auth + exact UID staff target (one enabled default target); change attribution unavailable. Master-off recommended, not silently changed. Cloud Build Viewer optional for build investigation only.

## Nov 11 — login-to-records readiness audit
- [x] Read current portal source and Hub snapshot/live request client: claim hydrates reports+letters up to 120s; live Hub aborts at 15s. Prior exported reissue cohort 501 now 500 unhydrated/unbound, one claimed-complete (not identical to original 501 expired bucket).
- [x] Live recovery config absent; standing queue one deferred since Sep21, no drain checkpoints. Claimed-incomplete cause recorded CLAIM_SOFT_BUDGET_REACHED; baseline completeness remains unverified.
- [x] Located reported member by name/record ID: invited, unbound, no hydration status; both old tokens expired. No individual login failure attribution or Auth lookup available; no member impersonation.
- [x] Report recorded in portal-invite-waves/LOGIN-RECORDS-READINESS-2026-11-11.md; no production writes/sends/deploy. Observed social master/default-practice flags true; did not change them.
- [ ] BLOCKED: current metadata/log/Auth reads denied despite prior grants; restore intended read-only access to verify Driver version, Tick/feed runtime and named login failure.
- [ ] BLOCKED: owning Hub claim-timeout repair, approved recovery-drain enable/recovery, and authorized synthetic/staff claim-to-session-to-records walkthrough required before wave-one certification.

## Nov 11 — group-only invitation opt-out
- [x] Amended PR #596 at c299b2a: configured ASM group with concrete 36716 tests, global subscription tracking explicitly disabled, clicks off/opens on; three published files byte-verified.
- [x] Nine focused sender/receiver classification tests pass; group_unsubscribe still yields hard emailSuppression. Review documentation updated; local suppression remains portal address-wide, no SendGrid global-list write.
- [ ] BLOCKED: owning release plus authorized live opt-out must prove membership in ASM group 36716, no new global unsubscribe, genuine signed event/emailSuppression and next-invite denial; no SendGrid access available here.

## Nov 11 — invite MIME and unsubscribe headers
- [x] Replace raw mailto proposal with configured SendGrid ASM group + group links in both alternatives + per-message subscription tracking; preserve clicks off/opens on and existing receiver.
- [x] PR #596 amended 3dc8e974; four files read back byte-verified; nine focused tests pass. Production variable wiring added; no configured ID or live integration claimed.
- [ ] BLOCKED: owner must supply/create main-account Portal Invitations group and set SENDGRID_PORTAL_INVITE_ASM_GROUP_ID_PRODUCTION repository variable; no SendGrid connection/access available. Verify Unsubscribe/Group Unsubscribe subscriptions and actual opt-out → event → suppression → next-invite denial before wave 1.
- [x] Owner confirms health@primecarevip.com is monitored; clarified mailto requests do not automatically generate SendGrid unsubscribe events or suppression writes.
- [x] Mailbox-to-suppression proposal superseded by requested SendGrid-managed opt-outs; no mailbox parsing or new endpoint.
- [x] Current main sender HTML-only/no unsubscribe header; added text/plain + HTML alternatives and static mailbox List-Unsubscribe. Five sender tests pass.
- [x] PR #596 amended aa9683f9; committed bytes verified. No List-Unsubscribe-Post without HTTPS POST suppression handler. No sends/deploy/wave approval.
- [ ] BLOCKED on owner config/merge/deploy and authorized staff test: verify delivered MIME, DKIM and SendGrid-managed header/opt-out behavior. No live sends or wave release.

## Nov 10 — portal invite tracking and one staff test
- [x] PR #596 e1d6fbf: normal shared invite/reissue sender clicks off (HTML/plain text), opens on; 3 behavioral tests pass. Owning-project merge/deploy pending; no live tracking change claimed.
- [ ] BLOCKED: single non-member test not sent; configured portal-admin identity denied secretmanager.versions.access for existing SENDGRID_API_KEY (HTTP403). No claim minted, member selected or wave started. Requires narrowly scoped operator execution/access.
- [ ] BLOCKED on actual authorized test send: verify accepted send and matching genuine portal emailEvents category. Wave holds stay unchanged; Gmail DMARC inspection owner-operated.

## Nov 10 — #695 production function rollout timeout
- [x] After temporary grants, read gen1 operation/build/startup logs: build SUCCESS; retry code9 operation already in progress; original ends code10 Operation interrupted at 20:30:24 UTC. Driver remains ACTIVE old version24; no runtime startup crash logs returned.
- [x] Compared #595 against parent: no hydration driver, entrypoint, workflow, dependency manifest or lockfile changes. Pre-existing/rebuild-time cause remains unverified pending GCP.
- [x] Run logs show webhook and adminBatchReissue successful updates on retry; runner is a merged operator script, not a deployed function. No run performed.
- [x] Live webhook ACTIVE v4 updateTime 2026-11-10T20:28:38.890Z; successful #695 audit operations/hash provenance verified. Reissue ACTIVE v23 updateTime 20:28:48.047Z. Independent source download denied sourceCodeGet/object read; signed event acceptance not performed.
- [ ] BLOCKED: deeper post-build interruption cause absent from accessible GCP records; no proven code fix. Report before any redeploy; no blind rerun, sends, flag changes, IAM changes or trigger registration. Findings saved in portal-invite-waves/DEPLOY-695-INVESTIGATION.md; temporary grants may be revoked after owner review.

## Nov 9 — B4 / #593 red-team stateful failures
- [x] Red-team fixtures seed true-case authUid (bindMember shape); positives 200; denials 404 RECORD_NOT_AVAILABLE no PHI
- [x] guardian-uid-case-d068 asserts exact-case caller contract + retired allowlist; mutation check red; pushed fbf2bb6c, Red-team CI green
- [x] Firestore-side prod audit: 0 drift / 0 duplicate across 305 login-bound; 2 active have authUid but no firebaseUid (pre-existing lockout)
- [x] Nov 9 17:36 UTC read-only live Auth rerun succeeded: 1,036 active Hint members, 269 login-bound; 0 stored authUids fail exact live Auth resolution. Broader audit flags 3 active records: 2 missing firebaseUid and 1 multiple live Auth UIDs sharing lowercase form. All 305 login-bound portal records have live exact authUid resolution.
- [x] Nov 9 17:46 UTC collision review: live firebaseUid query size=1; enabled exact-owner password account is bound and resolves under B4; enabled lowercase account has no exact authUid binding and fails AUTH_UID_MISMATCH. size>1 AMBIGUOUS_BINDING guard unchanged; no production sign-in or mutation performed.
- [ ] BLOCKED ON OWNER: authorize repair of 2 missing firebaseUid bindings before release; no merge/deploy or production mutation performed.

## Nov 9 — B4 Elation read-side allowlist retirement
- [x] Audited all nine reads plus shared artifact helper; preserved Bearer verification and added original token.uid exact patient.authUid validation after existing index lookup. No membership gate; guardian controls unchanged.
- [x] Removed read call-site containment only; shared accessGate and all non-read/provisioning/deploy/rules sources byte-unchanged. Exact committed CI runner 40 emulator + 15 focused tests PASS; existing guardian/no-blocker/discovery/roster/auto-invite/refill suites PASS.
- [x] Opened PR #593 at 8b6c4926 (Closes documented #403; Issues create/read 403). Published 20-file scope and critical source verified, complete review patch delivered; no merge/deploy. GitHub checks read 403; Actions status queried separately.

## Nov 9 — portal SendGrid receiver PR #559 / issue #362
- [x] Key correction published at 00e2b930: SENDGRID_PORTAL_WEBHOOK_SIGNING_KEY only, no CRM fallback. Recorded main-account portal vs CRM-subuser topology documented; 33 receiver + 29 real Firestore + 2 no-blocker tests PASS. No merge/deploy, secrets/settings unchanged.
- [x] #559 amended at 48dc6830 against current callable-only main; Closes #362. Existing SENDGRID_WEBHOOK_SIGNING_KEY reference, signed raw bytes, atomic event+suppression, admin-read/client-write-denied collections; CRM unchanged.
- [x] 32 receiver/retry + 29 real Firestore + 2 no-blocker entrypoint checks PASS; existing autosender suite PASS. Full review patch saved; PR body/comment updated; no merge/deploy or flag/trigger changes.
- Release prerequisite (not authorized): populate NEW SENDGRID_PORTAL_WEBHOOK_SIGNING_KEY with main-account portal Event Webhook public verification key and grant portal runtime access; leave CRM key unchanged, configure distinct webhook and verify recent authentic feed only after separate release approval. Live SendGrid settings not audited.

## Nov 6 — D-070 production Google audience wiring
- [x] PR #592 (e0bc4b89): exactly two additions in deploy-production.yml using SOCIAL_GOOGLE_CLIENT_IDS_PRODUCTION and project-scoped env output; references #585 because GitHub Issues read/create denied HTTP403. YAML, populated/empty env smoke checks and published PR one-file/two-addition scope PASS. No merge/deploy; Apple omitted, flags and triggers untouched.

## Nov 5 18:31 — production Google audience and Hub applied review
- [ ] Configure production social callable Google audience — BLOCKED: production metadata/update permissions unavailable (403); GitHub Actions secret listing also 403. Verified main workflow omits audience wiring; saved review-only durable wiring patch. No deployment or live config verification.
- [ ] Apply reviewed callable-only Google frontend in My Health Hub — BLOCKED: owning-project chat required; snapshot still cb2ef5ec, read-only. Patch dry-run against current source and 10 focused tests PASS; no applied native diff or live verification.
- No flag-on, trigger registration or canary authorized.

## Nov 5 — PR #589 callable-only deployment split
- [x] #589 amended at 3b6c8390: blocker require/exports removed, all five callables retained, contract/rollout updated. Required-check regression fails before/passes after; 15 nonce/no-mutation/deploy + 24 emulator PASS locally. Published entrypoint verified; owner review comment posted. No merge/deploy; flags off, triggers None.
- [x] Amended-head required CI run 41948865662 / social-signin-emulator SUCCESS. Owner re-verifies before Michael merges; no agent merge/deploy. Blocking audience repair/registered-hosted gate remains separate #588 work, not authorized by this amendment.

## Nov 5 — PR #589 required gate migration
- [x] Preserved social-signin-gate / social-signin-emulator; logical nonce/no-mutation (13) + Auth/Firestore/Functions (24) PASS locally and GitHub run 41944661028 SUCCESS. Removed duplicate workflow and two obsolete native-link files. #589 Ready for review at 5d1394a9; no merge/deploy, flags off, triggers None.

## Nov 4 — genuine Google hosted verification
- [x] Saved Google audience verified on all five ACTIVE isolated callables; test page published and browser-checked on both Firebase Hosting origins. Project-guarded testGoogleHarness ACTIVE; 12 nonce and 3 isolation tests pass.
- [x] Owner granted testgoogleharness public invoker. Corrected inherited FUNCTION_TARGET from socialLinkExisting to testGoogleHarness on disposable service only; live Prepare succeeds and Google button renders. Browser-check lease released. No genuine sessions/results yet.
- [ ] Owner A session failed after mapping/attempt completion; no success report. Deployed safe stage diagnostics to test harness; awaiting fresh A to isolate failure, then B/C. Test flags restored false. B adapters synthetic; no new-claim/hydration certification.
- [x] Native providers disabled and triggers None verified; production unchanged. Harness prepare never enables flags; completion enables test-only flags after genuine designated identity verification and restores off in finally.

## Nov 3 — mobile iOS Firestore certificate security patch
- [x] Inspected artifacts/mobile; opened draft PR #590 (f8a34d5): ios.env Firebase SDK 12.19.3 pin on all EAS profiles, post-pod-install lockfile gate/artifact, unchanged Expo54/RNFirebase24 dependencies. Only six mobile files changed.
- [x] Exact committed checker blob verified; 13 acceptance/rejection tests PASS, syntax PASS, Android no-op PASS. RNFBApp24 env override and EAS post-install ordering verified upstream; native compatibility still requires actual build.
- [ ] Open/link security issue — BLOCKED: GitHub connected token Issues write denied HTTP403 (PR creation worked).
- [ ] Run EAS iOS rebuild, inspect its actual Podfile.lock, and redistribute — BLOCKED: no Expo/EAS authentication available; current App Store build number/signing/release access unverified. No accepted remote lockfile or distribution yet.

## Nov 1 19:54 — genuine Google session setup
- [x] Owner clarified scope: real Google audience/nonce/signature; Apple deferred to synthetic/unit; Elation/Twilio synthetic/stubbed only, no production credentials.
- [ ] Obtain owner-operated Google test account and approved test web OAuth client; capture credentials through an interactive test-only browser session, never chat.
- [ ] Prepare isolated, clearly labeled Elation/Twilio adapters before full B; keep production unchanged and test flags off outside controlled runs.

## Nov 1 19:48 — runtime permission rerun
- [x] 18/18 hosted checks PASS with new runtime Auth/Firestore permissions; named synthetic staff availability and server-bound attempt creation now succeed. All earlier test permission blockers cleared.
- [ ] Full hosted A/B/C blocked on genuine nonce-bound provider sessions and approved synthetic-only Elation/Twilio integration, not permissions. Actual A mapping/mint, B classification/verification/claim/hydration, C classification and valid-session replay/concurrent completion remain unexecuted; no fixture substitution.
- [x] Test master/practice flags restored false, disabled providers/triggers None confirmed; sanitized results updated, production unchanged and canary held.

## Nov 1 19:14 — rerun after owner grants
- [x] All five test-only callable invoker policies verified allUsers; browser transport reaches application code. Five ACTIVE, audiences populated, native providers disabled, blockers None.
- [x] Fresh synthetic password and separately signed test-project custom-token exchange preserve true-case UID/password. Flag-off/anonymous guards pass; invalid-token direct-provider probes refused. Not A/B/C completion evidence.
- [ ] Hosted A/B/C blocked: runtime 30073293485-compute@developer.gserviceaccount.com cannot read Firebase Auth (INSUFFICIENT_PERMISSION) or Firestore (403). Only roles/cloudbuild.builds.builder observed; automation setIamPolicy repair denied 403. Needs test-project roles/firebaseauth.admin + roles/datastore.user on runtime.
- [ ] Genuine nonce-bound provider sessions and approved synthetic Elation/Twilio integration still unavailable; no signed-fixture substitution or production integration access.
- [x] Test master/practice flags restored off; sanitized report updated; production unchanged, canary held.

## Nov 1 18:54 — resume provisioned isolated test
- [x] Five #589 callables deployed and verified ACTIVE in pcvip-social-test/us-central1; audiences present, no blocking exports or production changes.
- [x] Native providers disabled, triggers None; direct refusal probes OPERATION_NOT_ALLOWED. Fresh password and independently signed test-project custom token preserve true-case synthetic UID; NOT path-A evidence.
- [ ] Hosted A/B/C BLOCKED: endpoint invoker policy missing (401/403); run.services.setIamPolicy denied. Genuine nonce-bound provider sessions and approved synthetic-only Elation/Twilio integration remain unavailable. No fixture substitution.
- [x] Sanitized report updated; test master/practice flags restored off; production canary held.

## Nov 1 14:28 — pcvip-social-test hosted verification
- [x] Disposable Editor access/billing/password/Firestore verified; native providers absent and blockers None. Both direct-provider probes returned OPERATION_NOT_ALLOWED with intentionally invalid test tokens.
- [ ] Five-callable deployment BLOCKED: secret IAM administration denied; bootstrap two-callable Cloud Build failed with runtime/build account missing permissions. Two FAILED resources only, no hosted callable success.
- [x] Synthetic chart/account/staff fixture and disabled test flags seeded; password sign-in succeeded with true-case UID. No production data/credentials transferred to test runtime.
- [ ] Hosted A/B/C gate BLOCKED: project-local signing (foreign signer CREDENTIAL_MISMATCH; test signer signBlob 403), genuine nonce-bound provider sessions, and synthetic-only Elation/Twilio path-B setup required. No fixture-JWKS substitutes used.
- [x] Sanitized results/precise blockers recorded in firebase-handoff/portal-social-disabled/HOSTED-TEST-2026-11-01.md; production untouched, canary held.

## Nov 1 13:07 — approved logical-link production PR
- [x] Real draft portal PR #589, commit ab9341d: logical mapping/nonce/reconciliation/staff gates, exports, explicit denied client collections and INTEGRATION-CONTRACT v1.82. Exact PR-layout checks: 24 emulator + 13 signed-token/no-mutation pass; Hub 10 focused tests pass.
- [ ] Existing social-signin-gate still requires migration from native provider-link/deletion assertions; new logical gate added, CI not certified green. No merge until both gates and hosted test pass.
- [x] Named staff/config setup and five-callable-only deployment scope documented in PR. Existing automatic production workflow can re-arm blocking exports, so merge remains held pending safe deployment plumbing; CRM untouched.
- [ ] Live server audience confirmation blocked by Cloud Functions metadata HTTP 403 under lovable-portal-readonly. Main env source has correct Google web audience and Apple Services ID; public Google setting wired in Hub review source only.
- [ ] Apply/test v2 in My Health Hub and surface native diff — read-only cross-project tools cannot apply it. Refreshed patch dry-run applies to disposable cb2ef5ec copy; authenticated staff placement and browser flows remain unverified.
- [x] Owner chose separate disposable Identity Platform project, not production tenant.
- [ ] Hosted providers-disabled gate blocked on test project provisioning/access and genuine provider-token test sessions; not replaceable by emulators. Apple standalone return URL remains owner authorization prerequisite.
- Deployment conditional on green PR; flags off, triggers None; no canary or flag-on authorized.

## Nov 1 12:14 — disabled-provider bypass and remaining canary gates
- [x] Documented distinction: custom auth supports logical mapping with native providers disabled; current build performs native providerToLink whose disabled-provider production acceptance is unverified. Review in firebase-handoff/portal-social-ui/PROVIDERS-DISABLED-REVIEW.md. No provider/config/account changes.
- [x] Live us-central1 check: all three social callables return SOCIAL_SIGNIN_DISABLED; reviewed frontend tests 10/10 pass.
- [x] Review-only logical mapping/nonce/replay/staff availability proposal and updated Hub source prepared; no Auth update/delete or native linking. Claim failures retain reconciliation holds. Local signed-token, helper and Functions callable emulator checks run; no hosted certification.
- [ ] BLOCKED: owning portal repository integration/full existing suite and denied client-write rules; isolated hosted providers-disabled/custom-token verification needs an approved isolated project/tenant. Current production flow unchanged.
- [ ] BLOCKED: signed-out staff bootstrap/UI placement is not supplied by authenticated-only availability; apply and browser-verify in My Health Hub, whose cross-project access is read-only here.
- [ ] Google reference is present server-side but Hub public configuration remains unset; Apple standalone Services-ID return URL awaits owner authorization. Auth provider/account-link config reads returned 403, not verified.
- [ ] Apply approved frontend in My Health Hub and verify real A/B/C, fresh password/custom-token and true-case UID read-back — blocked here by read-only cross-project access and hard-off production flow.
- Flag off, both blocking triggers None, canary held. No provider-enable or re-registration authorization.

## Nov 1 — callable-only My Health Hub frontend and deferred blocking hardening
- [x] Owner request recorded: keep My Health Hub, provider tokens -> reviewed callables -> custom token; review diff before staff. #588 deferred; future resource-only deployment and isolated Identity Platform audience verification only.
- [x] Deployed socialSignIn.js at 081627b confirms linking/minting has no blocking-handler dependency; official Identity Platform docs exclude custom authentication from blocking functions.
- [x] Deferral/registration hold posted to PR #588; no merge/deploy/registration/flag/account changes.
- [x] Review-only frontend source/diff prepared from Hub cb2ef5ec; 10 callable/reset logic tests pass. Includes hard-off controls, custom-token-only flow, reset failure propagation. NOT applied or live; project-native diff/PR and browser checks require My Health Hub chat (cross-project writes unsupported).
- [ ] BLOCKED: actual provider popup integration needs public Google client ID and owner-authorized Apple popup return URL/config; no configuration guessed or changed.
- [ ] BLOCKED: before canary, review direct social sign-in bypass risk with providers enabled and triggers None; UI/server flags do not constrain Identity Platform's direct provider endpoint.
- [ ] BLOCKED: server-bound provider nonce/replay review and safe frontend availability gating are needed before activating this review-only patch; current provider validator does not validate an expected nonce.
- Flag off, triggers None, canary hold remain unchanged.

## Oct 31 17:11 — Hub compatibility and controlled registration
- [x] Live Hub firebase-Dw9gVZYY.js confirms prive-care-vip Auth and us-central1 functions; existing signInWithToken accepts linking callables' true-case custom token. Frontend integration, not rearchitecture; 267 CLEAN remains prior preflight evidence, not live social verification.
- [x] PR #588 remains open at fc29f2e; current main/retry deployments create/update blocking endpoints and Firebase CLI registers triggers. It does NOT support deploy-without-arming. Registration checker only validates an exported config; signed fixtures are not production-issued blocking tokens.
- [ ] BLOCKED: #588 needs a reviewed resource-only deployment path with no Identity Platform config mutation, fail-closed permissions and pre/post None checks before merge; genuine production blocking event testing cannot occur with both project triggers None without an separately approved isolated testing arrangement.
- [ ] BLOCKED: social controls/reset repair must be made in My Health Hub itself; this project's cross-project snapshot is read-only.
- Keep custom domain unchanged, flag off, triggers None, canary held; no production changes authorized.

## Oct 31 — deployed social sign-in health and owner login
- [x] Incident audience repair drafted in issue #587 / PR #588 (fc29f2e): version-locked exact-URI SDK backport, explicit us-east1, registration checker; 19 signed-token/registration tests + 19 real emulator tests + 29 quick tests pass. Original SDK fails six regression cases. Clean install/postinstall validated. Required gate updated; GitHub runs still in progress. Reviewer root-path concern disproved with actual providers/identity.js resolution.
- [ ] BLOCKED: My Health Hub frontend must be edited in its own Lovable chat (cross-project checkout is read-only); owner chose KEEP it at care.primecarevip.com. Add reviewed provider-token/callable social flow, keep display flag off, and stop masking reset-send errors. Do not repoint DNS to Firebase web-member.
- Owner mitigation at 16:50 UTC: both blocking triggers set to None; sign-ins restored. Keep triggers unregistered, flag off, and canary held until fixes and fresh sign-ins are verified.
- [x] Temporary reader roles worked; read-only capture completed Oct 31 16:40 UTC. Since 16:09:03: beforeSocialSignIn 4 requests, all HTTP 500 (SDK blocking-token audience mismatch: expected run.app, received cloudfunctions.net URL). beforeSocialCreate no requests observed. No password-attempt audit records or usable success-rate baseline available; canary health gate FAILED.
- [x] Owner Auth verified enabled, password-only, exact email and true-case authUid; deployed resolver recheck CLEAN/path A/eligible. Failed attempt cannot be tied to an individual from available logs; blocking SDK errors are proven, wrong password is not.
- [x] Public member login inspected: Forgot password clickable with empty email, notice displayed, no page JavaScript errors; populated-email/send path not exercised.
- [x] Public login masks all sign-in errors and reset failures; public asset bundle differs from artifacts/web-member source at 081627b. No frontend edits made.
- [x] Hosting provenance: #690 built index-SVIkYpg8.js and released care-primecarevip at 16:03:57; care-primecarevip.web.app serves that exact entry. care.primecarevip.com serves separate index-DRMfWF7U.js + login-DHi2AFTy.js through Cloudflare. Custom-address serving source remains unidentified; not a skipped #690 Hosting deployment.
- [ ] BLOCKED: separate owner approval to merge/deploy/re-register PR #588; broad portal-functions deployment would re-register triggers. Keep both None. Validate fresh password/custom-token sign-ins after authorized registration before canary.
- [x] Custom-address provenance resolved: live login implementation matches My Health Hub snapshot cb2ef5ec, not Firebase web-member. Repair handoff recorded in PR #588 plans/MY-HEALTH-HUB-SOCIAL-REPAIR.md; UI remains blocked on work in that project.
- [x] Deploy #690 verified green: Oct 31 16:02:36–16:09:03 UTC; deployed blocking source preserves password/custom-token no-I/O pass-through (source evidence only).
- Rollout flag remains off; no canary or deployment authorized.

## D-317 — durable slow-chart hydration recovery (in progress)
- [x] Issue number attempt — GitHub Issues API still 403; MK must file (proposed #530 designator) (API has been 403; propose designator if blocked)
- [x] Shared terminal-status helper (`hydrationStatus` write out of `claimAccount.js`)
- [x] Claim-time soft budget ~120s → `deferred` + `hydrationRunId` + enqueue on recovery run doc
- [x] Hydration recovery driver (deferred + stale pending, armed/opt-in, reports + letters)
- [x] Letters HTTP/bridge wrapper for `backfillElationLetters`
- [x] Token settlement for stranded tokens on completion
- [x] INTEGRATION-CONTRACT.md v1.59 (`deferred` status + letters surface) + D-023 heads-up
- [x] Unit tests (16 passing): soft-budget deferral, driver pickup, shared status helper
- [x] Report issue number, contract diff, run plan. No deploy / no run until MK approves.

## Open (blocked)
- Real-member activation recheck after a member re-clicks their old link (waiting on MK signal)

- [ ] BLOCKED ON MK: file the D-317 issue, approve deploy, then dry-run + cap:1 for 1370412230508545

## Guardian model — Phase A (non-patient guardian accounts + proxy reads) — BUILT, PR #560, parked
- [x] Guardian account record + chartless activation path
- [x] Guardian link keyed on guardian account (not chart); explicit positive authorization check
- [x] Replace "caller must own a chart" fence; explicit empty/missing id rejection
- [x] Wire medications/allergies/problems/appointments through the shared subject resolver
- [x] Read-time age-18 gate (moved from Phase C)
- [x] Negative tests: no links; linked to X requesting Y; null/empty ids both sides (26 tests green)
- [x] DECISION-LOG D-409 (legal approved 2026-09-21) + INTEGRATION-CONTRACT v1.69
- [ ] BLOCKED: named-test-account walkthrough needs a deploy (emulator/staging) — not authorized yet
- [ ] Arming gated on A + B together; master switch off, allowlist empty
- [ ] Phase B policy filter (allow-all default, state/age/category)
- [ ] Phase C approaching-18 operator report only
- [ ] Phase D transition: DOB second factor + verified OTP contact before account/access

- [ ] CRM crmdb Firestore target — draft PR #565 built + verified. HOLDS: (1) Greg confirms CRM frontend is callable-only, else scoped rules; (2) move ci-staged/*.yml into .github/workflows (token lacks workflow scope); (3) Greg: 26 vs 27 indexes

## Refresh-email-from-chart (PR #574) — code approved 2026-10-08
- [ ] BLOCKED ON RYAN: review + confirm main is deploy-safe, then merge/deploy
- [ ] At go-live: confirm the Portal tab "Refresh email from chart" button works end to end (re-enable if greyed out)
- [ ] Future ticket: store true-case authUid on claimed records (removes email fallback; firebaseUid-only partial failures currently need manual reconcile after 409)

## Member auto-provisioning rollout (#557 discovery, #558 auto-invite)
- [x] Dale Hershman set up + invited manually (2026-10-13)
- [x] Safeguard gaps closed, shared email helper, emulator tests + CI (#557 8/8, #558 9/9)
- [x] #557 conflicts resolved; #558 rebased on #557
- [x] Backlog backfill PR #575 (stacked on #558, 5/5 tests)
- [x] #557 fails closed on missing/empty Hint key (13/13); #559 merged with main + renumbered v1.76; all CI green
- [x] #576 status fix (invites persist "invited") + reconcile script; #577 lockfile issue filed for Greg
- [ ] BLOCKED ON TEAM: review #576, #557 → #558 → #575; Greg confirms main deploy-safe; Michael merges in order
- [ ] BLOCKED: #559 needs a named owner for merge → deploy → confirmed events; #558 can't send until then
- [ ] Before arming #557: create `HINT_PRACTICE_API_KEY` secret + grant runtime access; 1 week report-only, then creation-only
- [ ] Dale: after #576 deploys, run reconcile for his chart, then confirm record reads "invited"

- [ ] Scope portal functions deploy to `functions:portal-functions` (draft PR + issue) — blocked: GitHub token rejected (401), user checking via Chrome agent

## Move 1 — Google + Apple portal sign-in (#585, draft PR #586)
- [x] Issue #585 + draft PR #586: callables, linking core, blocking functions (unexported), 24 unit tests, Firestore flag
- [x] Identity Platform enabled (IDENTITY_PLATFORM), confirmed by owner
- [x] Twilio Verify replaces hand-rolled codes (commit b8351cf)
- [ ] BLOCKED ON OWNER: lift COMPLIANCE_HOLD + bind Twilio secrets only after BAA (Verify) + A2P 10DLC confirmed
- [x] Full path A/B flow, blocking handlers exported default-off, governed claim, exclusions, phone rules (b8351cf)
- [x] Emulator merge gate: 17/17 real Auth+Firestore+Functions tests; unit 29/29
- [ ] BLOCKED ON OWNER: add workflow file + required check `social-signin-emulator`
- [x] Provider/domain checklist delivered; owner configuring Google/Apple/Twilio
- [x] Google support email care@primecarevip.com; no care-preview (localhost + firebaseapp.com test, canary on care.primecarevip.com)
- [x] Review PR #586 against updated owner requirements (2026-10-19); report and owner checklist delivered, sign-in code unchanged
- [ ] Hub UI remains unfinished; do not expose social buttons before reviewed linking flow is ready
- [x] Dry-run produced 2026-10-29 (992 active); per-member ID-only file in Files
- [x] Dry-run approved 2026-10-29; canary staff first, then small member group
- [ ] BLOCKED ON OWNER: confirm ~270 existing logins valid before real-member test
- [ ] BLOCKED ON OWNER: separate sign-off to deploy blocking functions (watch existing sign-ins)
- [x] Invite list email pre-check (free MX + syntax check, read-only; review import files produced 2026-11-10)
- [ ] Team reviews and applies the inviteEmailCorrections import (2 rows); suppression import is empty (blocked on: team review)
- [x] Invite wave runner (issue #594) built report-only; waiting on domain prep + wave 1 approval
- [ ] Hold: 64 no-account adults (account creation gated), 194 minors (guardian policy pending)
- [ ] Review: 1 under-18 with portal access, 2 under-18 with expired direct invites

- [x] #597 / PR #598: admin Issue invite + 18th-birthday sweep honour emailSuppression and Portal Invitations group; 12 checks green; not merged/deployed. Follow-up: human-run issueInvites CLI also bypasses opt-outs.

## Nov 27 — #634 backfill age gate
- [x] Verified deployed main d5a96f35 (Deploy #716 success), shared #615 age evaluator and no intentional minor backfill cohort path.
- [x] Draft PR #635 (Closes #634), fix/provision-roster-age-gate, head 393ca92038a46fe956420234a7586f1987df9c71; four files only, 96 local tests, all 12 hosted workflows green incl full real claim-hydration-gate. Historical docs preserved; diff/evidence delivered. No merge/deploy/arming/sends.

## Nov 28 — #636 backfill Hint-membership gate
- [x] Verified current main 1d77a914 (#635), successful Deploy #717, ACTIVE Appspot runtime, SELECT order, and shared membership helpers.
- [x] Owner cleared verify-first item 3 empirically: same Appspot runtime successfully performed Hint lookups (8 provisioned in a recent tick; 33 discovery docs total). Diagnostic IAM-read 403 is not runtime denial.
- [x] Draft PR #637 (Closes #636), fix/provision-roster-hint-gate, head b8c8ceaa040293480c1ce46bb1e0326aae1610b7; four scoped files, 121 local tests, all 13 hosted runs green incl full real claim-hydration-gate46090219873 and social/roster gates. Published bytes and unchanged historical docs verified; diff/review delivered. No merge/deploy/arming/sends; all operational holds remain.

## Call recordings: 6-year retention + transcripts
- [x] First RingCentral sync/recordings checked: 28 saved, 0 failed, ~18 MB/day
- [x] Recordings Storage deletion rule set to 2,190 days on ops-recordings/ (owner, Nov 29)
- [x] Transcription + 6-year cleanup: issue #641, draft PR #642 (off by default)
- [x] appspot SA granted roles/aiplatform.user
- [x] #642 merged; independently verified production deployment #721 success on 3c332752071c516dc5fef635458e1a64eddb762c.
- [x] Separate draft activation PR #643 on chore/arm-call-transcription; verified diff adds only TRANSCRIPTION_ENABLED=true. No merge/deploy/production activation by agent.
- [x] #643 squash-merged; independently verified production deployment #722 success on 78a025a22b00ece995a84b02361fe6d4b766e858.
- [x] Deployment-wiring fix prepared in draft PR #644, fix/transcription-production-env, head 16348cd7f2ef27b3a0a50befda1f9806f257468b: only workflow + deployment tests, 7 new actual-shell cases; isolated local suite 55 passed. Carries only the reviewed transcription key to the project env, defaults missing to false, rejects invalid/duplicate values, and preserves other controls. No merge/deploy/manual invocation.
- [ ] Owner: review/merge #644 and wait for green deployment; verify the live transcription flag, a scheduled run, and saved transcripts. Production remains blocked until this deploy: flag absent and zero transcripts at Nov 29 23:52 UTC read-only check.
