# Admin → Automations tab

## Goal
Add an "Automations" tab to the Admin page so staff can see every scheduled automation in one place: what it does, when it runs, whether it's running, and where it stands in the move from Grok.

## What staff will see
- Summary cards at the top: total, Active, Paused and Needs check, and a count for each migration stage.
- Filters: search box, bot or area, status, and migration stage (Grok only / Running side by side / Moved / Retired).
- One row per automation with these columns:
  - name
  - bot or area
  - status badge
  - schedule in plain Eastern time
  - next run (worked out from the schedule)
  - what it does (one line)
  - where it runs (Grok or Firebase)
  - migration stage
- A "Needs check" callout for Provider Morning Email (keep off so providers don't get two briefs) and Overnight sweep (file last written Nov 27).
- A "How sure are we" note on each row. Only Percy's 3 routines come from real saved instructions. Grok rebuilt the rest, and times it marked "inferred" or "not confirmed" are flagged.
- A second section, "Already running in Firebase," listing the automations we've built:
  - RingCentral sync every 5 minutes
  - recording saves
  - transcription
  - 6-year cleanup
  - portal member discovery, auto-invite (held) and records Recovery

## Contents
- All 38 Grok routines from the report with full schedules: 25 active, 11 paused, 2 need check. That includes the 5 routines whose times were cut off before:
  - Callback watch: 7:15 AM to 9:45 PM
  - After-hours check: hourly overnight
  - Refill check: weekdays 8 AM to 6 PM, plus weekend times
  - Provider Route sync: Mon to Thu until 7:52 PM, Fri until 5:22 PM
  - End of Day Report: sends about 4:35 PM
- The on-demand bots (Chart Detective, Second Listen, Membership Desk) listed separately as "on request."
- Grok's 12 new automation ideas will not appear here. They stay on the backlog until you pick one.

## Read-only
The tab only displays information. It doesn't start, pause or change any automation, in Grok or Firebase.

## Later (not in this step)
Once the health check routine exists, each Firebase row will show its real last run and any failures. Until then the list is a fixed reference that gets updated as routines move.

## Technical details
- New `src/components/admin/AutomationsPanel.tsx`, registered as a tab in `src/pages/admin/AdminHome.tsx` next to the existing tabs. Same admin-only access as the rest of the page.
- Data in `src/lib/automations.ts`: a typed array with name, bot, status, scheduleText, cron[], cronConfidence (confirmed/inferred/not_confirmed), platform, migrationStage, summary and instructionSource. Plus a pure `nextRun(cron[], now)` helper evaluated in America/New_York.
- A small unit test in `src/test` for `nextRun`, covering weekday-only, multi-cron and paused cases, with values taken from the report's "Next run" column (for example, Bot Health Backstop at Sun 7:30 PM gives 8:20 PM).
- Semantic color tokens only; status badges reuse existing Badge variants.
- Update `docs/ops-migration/routine-inventory.md` with the now-complete times.
- Add an AGENTS.md rule: the Automations list lives in `src/lib/automations.ts` and is updated whenever a routine changes stage.
