# Morning brief step 4 — review-only portal mirror

Based on portal main f99b7b0346e510ac97547c6338f4d50d39565402. Not imported into Prime Care OS. No merge, deploy, flags, IAM or repository variable changes authorized.

Owner evidence: Lainey verified in Cloud Shell that the compute runtime has roles/secretmanager.secretAccessor on both ELATION_CLIENT_ID and ELATION_CLIENT_SECRET. No credential values were read or added. The next decision is D-429; the mirror includes only that new entry (the portal PR preserves all earlier entries).

Provider activity remains explicit-true, now shared with refill routing. Actual production physician activity fields have not been inspected here; the counts-only admin dry run must confirm roster inclusion before activation. All source fixtures are clearly fake.

Info@ is emailed and confirmed first. A separate once/day info@ delivery-status email reports actual provider failures without delaying or overwriting the full brief. This is necessary because future send results cannot appear in an earlier immutable email.

No-network checks: node --test --test-concurrency=2 functions/test/unit/ops-records-650.test.cjs functions/test/unit/ops-bridge-652.test.cjs functions/test/unit/ops-bridge-handler-652.test.cjs functions/test/unit/elation-refills-656.test.cjs functions/test/unit/morning-brief-656.test.cjs functions/test/unit/provider-briefs-656.test.cjs functions/test/unit/morning-brief-readiness-656.test.cjs

Draft PR: https://github.com/primecarevip/prime-care-vip-app-v2/pull/661
Head: 291b15a6b72066cea3210044e2ceadea920ab4a5
82/82 local no-network regression tests pass; independent review clean. All 18 GitHub workflows passed on the exact head; ops-records-gate 49063776778 includes real Firestore rules tests and claim-hydration-gate 49063776596 includes real Auth + Firestore tests.
