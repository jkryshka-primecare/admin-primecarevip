# Grok Bot migration: make Prime Care OS + Firebase the source of truth

## Goal
Move the 36 Grok Bot routines (24 active, 12 paused) and 4 on-demand bots into our own system. Data from Elation, Hint and RingCentral lands in the Firebase (Google Cloud) Firestore database; scheduled Firebase Cloud Functions do the bot work; Prime Care OS (this admin app) is the one screen staff use to see briefs, lists, drafts and approve anything.

Ground rules carried over from Grok and from our standing rules:
- Nothing goes to a member automatically. Every routine produces an internal list or a draft; a person approves sends.
- Hint and Elation stay read-only at first (Elation write-back stays parked until approved per routine).
- Members are matched by chart/patient ID, never by email.
- Grok keeps running each routine until ours has matched it side by side for 2 weeks; then that Grok routine is paused, not deleted.

## What exists today (verified)
- Elation and Hint: connected (live + sandbox credentials) and used by this app.
- Firebase: this app can read Firestore (read-only bridge) and the portal repo `prime-care-vip-app-v2` already runs scheduled Firebase functions (discovery, auto-invite, Recovery) under the Appspot service account with Hint access. That repo is where new Firestore functions belong, through our normal issue → branch → draft PR → owner merge flow.
- Google Calendar and GitHub: connected.
- Licence/certification expiry reminders already exist in the HR area of this app.
- NOT connected yet: RingCentral, Gmail/Google Workspace inboxes (info@, care@), Beetexting, QuickBooks, LabCorp, Quest. Most Communications, Fax, After-hours and Finance routines depend on these.

## Phase 0 — Urgent, this week (no build needed)
1. Send the DEA renewal reminder due ~Dec 1 manually (HR Bot is paused), or confirm it is already covered in this app's licence reminders.
2. Fix or note the stale overnight file (last written Nov 27) that Morning Brief reads.
3. Get from Grok the exact run times and prompts for every routine, including the "not verified" items (lab-result texts, routine order DMs, Meds and Results refresh, Percy's full list).

## Phase 1 — Foundation (data pipes into Firestore)
4. Inventory: one table of all 36 routines with owner, schedule, inputs, outputs, recipients, and keep/merge/retire decision. Retire known duplicates (old Hint contact sync, RC alerts test run, old Friday handoff, old missed-call routine, old Provider Morning Email).
5. Connect RingCentral (company account, server-side), Google Workspace mail for info@/care@, and later Beetexting/QuickBooks. Owner approves each connection and its scopes.
6. Design the Firestore layout (separate `ops` area, own security rules, admin-read / client-deny):
   - `ops_calls`, `ops_texts`, `ops_voicemails`, `ops_faxes` (RingCentral)
   - `ops_visits`, `ops_rx_drafts`, `ops_notes_open` (Elation, read-only mirror)
   - `ops_memberships`, `ops_invoices` (Hint, read-only mirror)
   - `ops_items` — one unified work-item queue (callback, refill, fax, lab, follow-up) with status, priority, provider, patient ID
   - `ops_briefs`, `ops_reports`, `ops_drafts` (outputs awaiting approval)
   - `ops_runs` — run log per routine (started, finished, counts, errors) for the health backstop
7. Build sync functions (scheduled, cursor-based, idempotent, PHI kept minimal):
   - RingCentral: calls/voicemail/texts every 5 min plus webhook where available
   - Elation: visits, unsigned Rx drafts, open notes, fax inbox every 15 min
   - Hint: memberships/invoices nightly + hourly deltas
8. Bot Health Backstop replacement: a routine that checks every sync and routine ran on time and alerts staff in RingCentral team chat + email.
9. Prime Care OS: new "Operations" area with Today, Work Queue, Drafts to approve, Reports and Routine Health pages (reads Firestore through the bridge; approvals go through a narrow server action that writes only the approval).

## Phase 2 — Read-only reports and briefs (lowest risk, highest daily value)
10. Morning Brief: early chat brief, per-provider briefs + Shayna's staff task list, mid-morning refresh (replaces Morning Brief + Percy Provider Morning Email + After-Hours Inbox summary + Overnight sweep).
11. End of Day: open visit notes per provider, End of Day Report (PDF), open Rx drafts report, Friday weekend on-call handoff (merge the two Friday routines).
12. Clinic Schedule: Provider Route sync from Elation visits to each provider's calendar (Google Calendar already connected).
13. Data dashboards: missed/voicemail calls by hour, text reply aging.

## Phase 3 — Triage and drafts (AI, staff approval required)
14. Callback watch: classify texts and info@/care@ mail as urgent / today / can wait into the Work Queue, with draft replies (AI via the built-in AI service; no PHI leaves our systems except to that service under our agreement — confirm BAA coverage first).
15. RC alerts: post urgent items and missed calls to RingCentral team chat.
16. After-hours check: approved acknowledgment text template, sent only within the approved rule set (needs explicit sign-off as the one auto-send exception, or keep as draft).
17. Refill check + Morning Rx drafts refresh: find refill requests in texts/faxes and list them; creating unsigned Rx drafts in Elation is a write — held until Elation write-back is approved.
18. Fax inbox filing: read and categorise faxes; filing into Elation is a write — held as above, list-only first.
19. Phone note drafts: transcribe provider calls into draft telephone notes, shown in Prime Care OS for the provider to copy/approve.
20. Routine order DMs, Lab-result and self-scheduling texts (draft queue first).

## Phase 4 — Specialty bots
21. Lab bots: LabCorp client-lab billing tally (uses existing pricing tables + Hint charge flow already in this app), Quest Boca order scan and chart message scan.
22. HR: front desk arrival check, time-off tracker (time-off calendar sync already exists here), licence/DEA reminders (already here — retire HR Bot version).
23. Finance: weekly QuickBooks bookkeeping review (after QuickBooks connection).
24. Care Captain monthly care-gap report.
25. On Call: weekend ring-order check (RingCentral write — needs explicit approval).
26. On-demand tools inside Prime Care OS: Chart Detective, Second Listen (private to owner), Membership Desk.

## Phase 5 — New ideas from the Grok report (after parity)
27. In ranked order: membership payment watch, cancellation/retention watch, quiet-member list, phone coverage report, unanswered text aging, cancelled-visit rebook list, pending enrollment follow-up, Monday after-hours recap, monthly revenue snapshot, per-provider open-notes nudge, stale lab-invoice close-out, weight-loss check-in cadence.

## Phase 6 — Cutover per routine
28. For each routine: run ours in shadow mode beside Grok for 2 weeks, compare outputs daily, owner signs off, pause the Grok routine, record it in the inventory.
29. After all routines are cut over: export anything Grok holds (spreadsheets, sheets, templates) into Firestore, then retire Grok access and keys.

## Order of first deliverables
```text
Week 1   Phase 0 + inventory (4) + Firestore layout (6) + connection approvals (5)
Week 2-3 Sync functions (7) + run log/backstop (8) + Operations area shell (9)
Week 3-5 Morning Brief, End of Day, Route sync (10-12) in shadow mode
Week 5+  Triage/drafts (14-20), then specialty bots, then new ideas
```

## Technical details
- Where code lives: scheduled sync/routine functions in the portal Firebase repo (`prime-care-vip-app-v2`) as Firebase Cloud Functions v2 with Cloud Scheduler, one issue + branch + draft PR per workstream, emulator tests, owner merges (merge to main deploys). This app has no managed scheduler, which is why scheduling lives on Firebase.
- Prime Care OS reads through the existing read-only `firestore-bridge`, extended with an allowlist for `ops_*` collections; approvals go through a new narrow function that can only flip a draft/item status and writes an audit event.
- Secrets: RingCentral JWT/client credentials and Gmail service-account delegation stored in Google Secret Manager for the Firebase functions; the Appspot service account gets accessor on each, owner-granted.
- Every sync stores a cursor document and is idempotent (upsert by source ID); every routine writes an `ops_runs` record; failures fail loud to the backstop.
- Firestore rules: `ops_*` admin-read only, client writes denied, enforced in emulator tests like the SendGrid collections.
- PHI: store IDs and minimum fields; AI calls send only what the task needs; Second Listen findings restricted to owner.
- Decisions to record in AGENTS.md as they are made (Firebase as ops store, approval-only sends, per-routine shadow cutover).

## Open questions for the owner
- Answered: lkieffer@primecarevip.com is the RingCentral admin and authorises the connection; SMS sending is required (connection needs send-SMS scope, not read-only).
- Answered: after-hours acknowledgment auto-sends. Today Grok writes replies from our triage protocols; after the move a Firebase triage function takes over: the triage protocol is stored as versioned rules in Firestore, the built-in AI service classifies each message and picks/fills the approved template, a rules check blocks anything outside the protocol (those go to staff as drafts), and every send is logged. It runs in shadow beside Grok before it is allowed to send.
- Answered: Elation write-back is unparked now and moves over by cutover. It never files or signs anything; it only creates pended/unsigned notes and Rx drafts for a provider to sign.
- Answered: yes, a BAA covers AI processing of member messages.
