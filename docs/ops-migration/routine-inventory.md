# Grok Bot routine inventory (Phase 1, task 4)

Source: "Prime Care VIP Bot Automations — Grok Bot" report, Nov 29 2026. 36 routines (24 active, 12 paused) + on-demand bots.
Decision key: KEEP = rebuild; MERGE = fold into named routine; RETIRE = duplicate/old, pause in Grok, do not rebuild; EXISTS = already in Prime Care OS.
Run times marked "?" must be confirmed from Grok (Phase 0, task 3). Phase = migration plan phase.

| # | Routine | Grok bot | Needs | Decision | Phase |
|---|---|---|---|---|---|
| 1 | Bot Health Backstop | Percy | ops_runs | KEEP (new backstop) | 1 |
| 2 | Provider Morning Email | Percy | Elation | RETIRE → merged into #4 | 2 |
| 3 | Early chat brief | Morning Brief | Elation, RingCentral, mail | KEEP | 2 |
| 4 | Provider briefs + staff tasks | Morning Brief | Elation, RingCentral | KEEP | 2 |
| 5 | Mid-morning chat brief | Morning Brief | same as #3 | KEEP | 2 |
| 6 | Callback watch | Communications | RingCentral SMS, info@/care@ mail, AI | KEEP | 3 |
| 7 | Phone note drafts (all providers) | Communications | RingCentral recordings, AI, Elation pended note | KEEP (pends only) | 3 |
| 8 | After-hours check | Communications | RingCentral SMS, triage rules, AI | KEEP (auto-send ack) | 3 |
| 9 | After-hours missed calls to on-call | Communications | RingCentral | RETIRE → merged into #8/#10 | 3 |
| 10 | RC alerts (live) | Communications | RingCentral team chat | KEEP | 3 |
| 11 | Daily Hint contact sync | Communications | Hint, Beetexting | KEEP (confirm Beetexting still used) | 4 |
| 12 | Overnight sweep | Communications | RingCentral, mail | MERGE → #3 | 2 |
| 13 | Text-response review sheet | Communications | RingCentral SMS, triage rules | KEEP (as report page) | 3 |
| 14 | Lab-result and self-scheduling texts | Communications | Elation, RingCentral SMS | KEEP (time ?) | 3 |
| 15 | Routine order DMs | Communications | Elation, RingCentral chat | KEEP (time ?) | 3 |
| 16 | Daily Hint contact sync (old) | Communication (old) | — | RETIRE (dup #11) | — |
| 17 | RC alerts test run | Communication (old) | — | RETIRE | — |
| 18 | After-Hours Inbox Morning Summary | After-Hours Inbox | mail | MERGE → #3 | 2 |
| 19 | Friday weekend on-call handoff (orig) | Weekend Handoff | — | RETIRE (dup #21) | — |
| 20 | Open visit notes summary | End of Day | Elation | KEEP | 2 |
| 21 | Friday weekend on-call handoff | End of Day | Elation, ops_items | KEEP | 2 |
| 22 | End of Day Report (PDF) | End Of Day Report | ops_items, voicemail | KEEP | 2 |
| 23 | Weekend ring-order check | On Call | RingCentral write | KEEP (owner approval) | 4 |
| 24 | Provider Route sync | Clinic Schedule | Elation, Google Calendar | KEEP | 2 |
| 25 | Elation fax inbox filing | Fax and Records | Elation, RingCentral fax | KEEP (categorise + pend, provider signs) | 3 |
| 26 | Refill check | Meds and Results | RingCentral SMS, fax, Elation | KEEP (unsigned Rx drafts) | 3 |
| 27 | Morning Rx drafts refresh | Meds and Results | Elation | KEEP (time ?) | 3 |
| 28 | End-of-day open Rx drafts report | Meds and Results | Elation | KEEP | 2 |
| 29 | Client-lab billing tally | LabCorp Bot | LabCorp pricing (EXISTS), Hint | KEEP | 4 |
| 30 | Boca chat order scan | Quest Lab Bot | RingCentral chat | KEEP | 4 |
| 31 | Chart message scan | Quest Lab Bot | Elation | KEEP | 4 |
| 32 | Weekly bookkeeping review | Finance | QuickBooks | KEEP (needs connection) | 4 |
| 33 | Care Captain monthly report | Care Captain | Elation | KEEP | 4 |
| 34 | Front desk arrival check | HR Bot | RingCentral activity | KEEP | 4 |
| 35 | Time-off tracker refresh | HR Bot | mail, time-off calendar (EXISTS) | KEEP | 4 |
| 36 | License renewal reminders | HR Bot | HR certifications (EXISTS) | EXISTS — load licences/DEA | 0/4 |

On-demand: Chart Detective, Second Listen (owner-only), Membership Desk, Quest Lab Bot → Prime Care OS tools, Phase 4. New Member Welcome / Results Ready: hidden, no routines — RETIRE.

Result: 29 to rebuild (incl. backstop), 7 retired/merged duplicates, 1 already in Prime Care OS.

## Connections needed (Phase 1, task 5)
| Service | Status | Who authorises |
|---|---|---|
| Elation | Connected | — |
| Hint | Connected | — |
| Google Calendar | Connected | — |
| RingCentral (calls, voicemail, SMS send, fax, team chat) | Not connected | lkieffer@primecarevip.com (RC admin) |
| Google Workspace mail info@ / care@ | Not connected | Workspace admin |
| Beetexting | Not connected; confirm still in use | Owner |
| QuickBooks | Not connected | Owner |
