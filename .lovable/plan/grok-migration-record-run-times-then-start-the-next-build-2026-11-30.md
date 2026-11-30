# Grok migration: record run times, then start the next build

## Status
- DEA renewal: done by the owner, so it is off the urgent list.
- Grok's report now lists 38 routines: 25 running, 11 paused and 2 that need a look.
- Run times are now readable. A few are still cut off on the right (listed below).
- The instructions for each routine are still folded shut. Only Percy's 3 routines came from their real saved instructions. The other 31 were pieced together by Grok.

## Step 1: Add run times to the routine list
Update the routine list in the portal repo so each Grok routine shows its Eastern run time. The new Firebase version will copy that time exactly during its two-week side-by-side run.

| Routine | Run time (ET) |
|---|---|
| Bot Health Backstop | Hourly, every day, about :20 |
| Early chat brief | Weekdays 5:30 AM |
| Overnight sweep (needs check) | Weekdays 5:45 AM, file due 6:15 |
| Morning Rx drafts reports | Weekdays 5:06 and 8:06 AM |
| Brief sections prep | Weekdays 6:12 AM |
| Provider morning briefs | Weekdays 6:30 AM |
| Provider Morning Email (needs check, keep off) | Weekdays 6:43 AM |
| Open visit notes summary | Weekdays 7:00 AM |
| Daily Hint contact sync | Weekdays about 7:43 AM |
| Routine order DMs | Weekdays about 7:45 AM |
| Client-lab billing tally | Weekdays about 7:54 to 8:00 AM |
| Mid-morning chat brief | Weekdays 8:50 AM |
| Results booking queue | Weekdays hourly, 8 AM to 5 PM |
| Self-scheduling texts | Weekdays 8 AM to 5 PM, several times |
| Refill check | Weekdays hourly from about 8 AM (exact times partly cut off) |
| Elation fax inbox filing | Hourly at :33, 8:33 AM to 8:33 PM |
| Callback watch | Daily at :15 and :45 from 7:15 AM (end time cut off) |
| Phone note drafts | Every 30 min, 7:00 AM to 8:30 PM |
| Provider Route sync | Every 15 min, Mon to Thu from 6:07 AM (end and Friday cut off) |
| End-of-day open Rx drafts report | Weekdays 3:57 PM |
| End of Day Report | Weekdays, gathers 4:15 PM (send time cut off) |
| Weekend ring-order check | Thu and Fri 3:33 PM |
| Friday weekend on-call handoff | Fridays 5:01 PM |
| After-hours check | Weeknights every 15 min from 5:30 PM; weekends every 15 min from 8 AM (end times cut off) |
| Text-response review sheet | Nightly about 9:55 PM |
| Weekly bookkeeping review | Mondays about 9 AM |
| Care Captain monthly report | 7th of each month, 6:45 AM |

The 11 paused routines keep their old times for reference only. None of them get rebuilt until you choose to.

## Step 2: Fill in the remaining gaps (needs you)
- Ask Grok for the routines whose times were cut off: Callback watch, After-hours check, Refill check, Provider Route sync and End of Day Report.
- Ask Grok for each routine's instructions as plain text, with each bot section opened.
- Send the after-hours triage protocol text.
- Overnight sweep: last written Nov 27. Fix it or tell me why, since the Morning Brief reads it.

## Step 3: Next build (in order)
1. info@ and care@ email copied into Firebase. Read-only, linked by patient ID. Needs your OK to connect Google Workspace mail, plus issue #645.
2. Health check that replaces Grok's Bot Health Backstop. Runs hourly at about :20 like Grok's, checks every sync and alerts staff in RingCentral team chat and by email.
3. Operations area in Prime Care OS: Today, Work Queue, Drafts to approve and Routine Health.
4. First routines run side by side with Grok, at Grok's exact times: Early chat brief, Provider morning briefs, Mid-morning chat brief and End of Day Report.

## Technical details
- Schedules become Firebase scheduled functions with timeZone America/New_York, in prime-care-vip-app-v2.
- The routine list lives at docs/ops-migration/routine-inventory.md. Add "Grok schedule (ET)" and "instruction source" columns: saved prompt, prompt copy or rebuilt by Grok.
- Grok's 12 new automation ideas go in a backlog section. None of them gets built until you pick it.
