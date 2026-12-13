# Provider briefs — review-only portal PR source

The portal owns the release; none of this source is imported into Prime Care OS. New branch: feat/morning-brief-656-step3, based on main 1088615a0f87aff1ff66e86b50cd7d3ad2be95d7 (merged #658).

Owner-approved behavior: Elation's active physician staff roster is the recipient source; IDs are physician/staff IDs, not Firebase UIDs. Practice addresses must be unique active-provider addresses. Full names and chart IDs only, no source-email subjects or medications. Unmatched communications and PCP errors stay info@ only. Returned communications are filtered globally before PCP partitioning. The info@ sender remains fixed and separate.

MORNING_BRIEF_ENABLED and PROVIDER_BRIEFS_ENABLED each default off; no env or deployment workflow changes. A provider/date claim and content-free send-attempt audit are persisted atomically before sending; failed/unknown attempts stay claimed, so same-day automatic retry cannot duplicate mail. Each provider failure is isolated and included in info@ status, including later same-day runs. Winning claim/audit records point to a uniquely keyed immutable attempt brief so repeat or racing invocations cannot overwrite sent history. Shared supporting opsRecords, opsHealth and Elation client are unchanged snapshots for tests.

Test with `node --test firebase-handoff/morning-brief-step3/functions/test/unit/*.test.cjs`. Fixtures and token strings are fake; tests do not use production credentials.

## PR evidence

- Draft PR: https://github.com/primecarevip/prime-care-vip-app-v2/pull/660
- Head: `a335593cb5f9687c425a779c5e7a26bdfbc236a9`, one ahead/zero behind base main. Exact remote file bytes read back and compared. Eight-file PR scope; no env/config/deploy-production.yml/rules/dependencies changed. Historical D-427 and earlier log entries preserved; D-428 appended in the owning PR.
- 61/61 no-network ops regression tests pass (18 new provider tests, 18 existing brief tests). Independent review identified deterministic brief overwrite; fixed with unique winning attempt history and a race/repeat regression using the real writer.
- All 18 GitHub workflows passed on this exact head, including ops-records-gate https://github.com/primecarevip/prime-care-vip-app-v2/actions/runs/49061292300 (no-network tests and Firestore rules emulator). No live delivery exercised, no merge, deploy or flags changed.

Earlier #658 deployment also completed successfully: https://github.com/primecarevip/prime-care-vip-app-v2/actions/runs/49060344057. This draft has not been merged/deployed and no sending flag was enabled.
