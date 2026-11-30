# Grok Bot routine inventory (Phase 1, task 4)

Source: "Prime Care VIP Bot Automations — Grok Bot" report, Nov 29 2026. 36 routines (24 active, 12 paused) + on-demand bots.
Decision key: KEEP = rebuild; MERGE = fold into named routine; RETIRE = duplicate/old, pause in Grok, do not rebuild; EXISTS = already in Prime Care OS.
Schedules from Grok landscape report (Nov 29 2026, 7:30 PM ET), all America/New_York. Firebase rebuilds match these times during shadow. Grok now counts 38 routines (Brief sections prep and Provider morning briefs split; folded into #4 here). Instruction source: only Percy's 3 are from saved prompts; others reconstructed by Grok — treat as approximate. All times now complete (half-size report). Still needed from Grok: plain-text instructions. Live staff view: Admin → Automations. Phase = migration plan phase.

| # | Routine | Grok bot | Needs | Decision | Phase | Grok schedule (ET) | Instruction source |
|---|---|---|---|---|---|---|---|
| 1 | Bot Health Backstop | Percy | ops_runs | KEEP (new backstop) | 1 | Hourly, every day, ~:20 | saved prompt |
| 2 | Provider Morning Email | Percy | Elation | RETIRE → merged into #4 | 2 | Weekdays 6:43 AM (needs check; keep off) | saved prompt |
| 3 | Early chat brief | Morning Brief | Elation, RingCentral, mail | KEEP | 2 | Weekdays 5:30 AM | rebuilt by Grok |
| 4 | Provider briefs + staff tasks | Morning Brief | Elation, RingCentral | KEEP | 2 | Weekdays 6:30 AM (prep 6:12 AM) | mixed (prep: saved prompt; briefs: rebuilt) |
| 5 | Mid-morning chat brief | Morning Brief | same as #3 | KEEP | 2 | Weekdays 8:50 AM | rebuilt by Grok |
| 6 | Callback watch | Communications | RingCentral SMS, info@/care@ mail, AI | KEEP | 3 | Daily :15/:45, 7:15 AM–9:45 PM | rebuilt by Grok |
| 7 | Phone note drafts (all providers) | Communications | RingCentral recordings, AI, Elation pended note | KEEP (pends only) | 3 | Every 30 min, 7:00 AM–8:30 PM | rebuilt by Grok |
| 8 | After-hours check | Communications | RingCentral SMS, triage rules, AI | KEEP (auto-send ack) | 3 | Weeknights every 15 min 5:30–9 PM, hourly 9 PM–7 AM; weekends every 15 min 8 AM–9 PM, hourly overnight | rebuilt by Grok |
| 9 | After-hours missed calls to on-call | Communications | RingCentral | RETIRE → merged into #8/#10 | 3 | Was every 10 min, 24/7 (paused) | rebuilt by Grok |
| 10 | RC alerts (live) | Communications | RingCentral team chat | KEEP | 3 | Weekday daytime + 5 PM (paused) | rebuilt by Grok |
| 11 | Daily Hint contact sync | Communications | Hint, Beetexting | KEEP (confirm Beetexting still used) | 4 | Weekdays ~7:43 AM | rebuilt by Grok |
| 12 | Overnight sweep | Communications | RingCentral, mail | MERGE → #3 | 2 | Weekdays 5:45 AM, file due 6:15 (needs check) | rebuilt by Grok |
| 13 | Text-response review sheet | Communications | RingCentral SMS, triage rules | KEEP (as report page) | 3 | Nightly ~9:55 PM | rebuilt by Grok |
| 14 | Lab-result and self-scheduling texts | Communications | Elation, RingCentral SMS | KEEP  | 3 | Weekdays 8 AM–5 PM, several times | rebuilt by Grok |
| 15 | Routine order DMs | Communications | Elation, RingCentral chat | KEEP  | 3 | Weekdays ~7:45 AM | rebuilt by Grok |
| 16 | Daily Hint contact sync (old) | Communication (old) | — | RETIRE (dup #11) | — | Was weekdays 7:43 AM (paused) | rebuilt by Grok |
| 17 | RC alerts test run | Communication (old) | — | RETIRE | — | Unknown (paused) | rebuilt by Grok |
| 18 | After-Hours Inbox Morning Summary | After-Hours Inbox | mail | MERGE → #3 | 2 | Was daily 7:06 AM (paused) | rebuilt by Grok |
| 19 | Friday weekend on-call handoff (orig) | Weekend Handoff | — | RETIRE (dup #21) | — | Was Fridays 5:01 PM (paused) | rebuilt by Grok |
| 20 | Open visit notes summary | End of Day | Elation | KEEP | 2 | Weekdays 7:00 AM | rebuilt by Grok |
| 21 | Friday weekend on-call handoff | End of Day | Elation, ops_items | KEEP | 2 | Fridays 5:01 PM | rebuilt by Grok |
| 22 | End of Day Report (PDF) | End Of Day Report | ops_items, voicemail | KEEP | 2 | Weekdays, gathers 4:15 PM, sends ~4:35 PM | rebuilt by Grok |
| 23 | Weekend ring-order check | On Call | RingCentral write | KEEP (owner approval) | 4 | Thu & Fri 3:33 PM | rebuilt by Grok |
| 24 | Provider Route sync | Clinic Schedule | Elation, Google Calendar | KEEP | 2 | Every 15 min, Mon–Thu 6:07 AM–7:52 PM; Fri 6:07 AM–5:22 PM; off weekends | rebuilt by Grok |
| 25 | Elation fax inbox filing | Fax and Records | Elation, RingCentral fax | KEEP (categorise + pend, provider signs) | 3 | Hourly :33, 8:33 AM–8:33 PM | rebuilt by Grok |
| 26 | Refill check | Meds and Results | RingCentral SMS, fax, Elation | KEEP (unsigned Rx drafts) | 3 | Weekdays hourly ~8 AM–6 PM; weekends 7:52/10:52 AM, 1:52/4:52/7:52 PM | rebuilt by Grok |
| 27 | Morning Rx drafts refresh | Meds and Results | Elation | KEEP  | 3 | Weekdays 5:06 & 8:06 AM | rebuilt by Grok |
| 28 | End-of-day open Rx drafts report | Meds and Results | Elation | KEEP | 2 | Weekdays 3:57 PM | rebuilt by Grok |
| 29 | Client-lab billing tally | LabCorp Bot | LabCorp pricing (EXISTS), Hint | KEEP | 4 | Weekdays ~7:54–8:00 AM | rebuilt by Grok |
| 30 | Boca chat order scan | Quest Lab Bot | RingCentral chat | KEEP | 4 | Was weekdays every 30 min from 8:19 AM (paused) | rebuilt by Grok |
| 31 | Chart message scan | Quest Lab Bot | Elation | KEEP | 4 | Was every 5 min from 8:01 AM (paused) | rebuilt by Grok |
| 32 | Weekly bookkeeping review | Finance | QuickBooks | KEEP (needs connection) | 4 | Mondays ~9 AM | rebuilt by Grok |
| 33 | Care Captain monthly report | Care Captain | Elation | KEEP | 4 | 7th monthly, 6:45 AM | rebuilt by Grok |
| 34 | Front desk arrival check | HR Bot | RingCentral activity | KEEP | 4 | Was weekday mornings + Fri (paused) | rebuilt by Grok |
| 35 | Time-off tracker refresh | HR Bot | mail, time-off calendar (EXISTS) | KEEP | 4 | Was weekdays 7:13 AM (paused) | rebuilt by Grok |
| 36 | License renewal reminders | HR Bot | HR certifications (EXISTS) | EXISTS — load licences (DEA renewed by owner Nov 29) | 0/4 | Was daily 8:23 AM (paused) | rebuilt by Grok |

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

## Grok's new automation ideas (backlog — not built until owner picks)
1 Membership payment watch · 2 Cancellation/retention watch · 3 Quiet-member check-in list · 4 Phone coverage report · 5 Unanswered text aging · 6 Cancelled-visit rebook list · 7 Pending enrollment follow-up · 8 Monday after-hours recap · 9 Monthly membership revenue snapshot · 10 Per-provider open-notes nudge · 11 Stale lab-invoice draft close-out · 12 Weight-loss check-in cadence. None sends to members on its own.
