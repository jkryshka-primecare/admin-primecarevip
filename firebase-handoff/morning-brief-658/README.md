# PR #658 revision (review-only mirror)

The owning portal PR is https://github.com/primecarevip/prime-care-vip-app-v2/pull/658 on feat/morning-brief-656-step2. This mirror is not imported into the admin app. Shared opsHealth, opsRecords and Elation client are unchanged supporting source for the fake-data tests, not new portal PR changes.

The revision changes morningBrief.js, infoSender.js, morningBriefTick.js, morning-brief-656.test.cjs and D-427. No deployment workflow, rules, dependencies, env files or flags are changed. Step 3 stays on hold.

Run the no-network tests with `node --test firebase-handoff/morning-brief-658/functions/test/unit/morning-brief-656.test.cjs`.

Full Elation-chart names and chart IDs appear only in the email/brief for existing chart-ID links. No email identity matching; unlinked mail uses its display name. Observed US federal holidays determine extended recap windows; the job still runs every day. Fixed trial recipients and a 30-second deadline protect sending. All test names, IDs and service tokens are synthetic.

## Verified revision

- Portal head: `3f3bdbd477347f13d6453670ea040cf27107b5f6`. One commit ahead, zero behind main `eab61a97019cdee1f33bb60890d11b02bd7ddca6` (merged #659). Same branch, PR remains open/unmerged. Remote file bytes were read back and compared with this revision. Historical decision log prefix preserved.
- 43/43 no-network ops unit/regression tests pass, including 18 morning-brief tests. Independent review found large-recap overflow; fixed with per-section character budgets and validated using the actual brief writer.
- All 18 GitHub workflows passed on this exact head, including ops-records-gate [49059763352](https://github.com/primecarevip/prime-care-vip-app-v2/actions/runs/49059763352) (no-network guards and real Firestore rules on emulator). No live send, merge, deployment or flag change occurred.
- Only the five requested revision files changed beyond the rebased original step 2. The existing entrypoint, health registry and ops-records gate edits remain. deploy-production.yml and firestore.rules are not changed in the PR.
