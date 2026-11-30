// Reference list of every scheduled automation (Grok routines + Firebase jobs).
// Source: Grok "Prime Care VIP Bot Automations" report, Nov 29 2026 7:30 PM ET.
// Update this file whenever a routine changes migration stage.

export type AutomationStatus = "active" | "paused" | "needs_check";
export type CronConfidence = "confirmed" | "inferred" | "not_confirmed";
export type Platform = "grok" | "firebase";
export type MigrationStage = "grok_only" | "shadow" | "moved" | "retired" | "firebase_native";
export type InstructionSource = "saved_prompt" | "prompt_copy" | "reconstructed" | "code";

export interface Automation {
  id: string;
  name: string;
  bot: string;
  status: AutomationStatus;
  scheduleText: string;
  cron: string[];
  cronConfidence: CronConfidence;
  platform: Platform;
  migrationStage: MigrationStage;
  summary: string;
  instructionSource: InstructionSource;
  note?: string;
}

type Row = [string, string, AutomationStatus, string, string[], CronConfidence, string, InstructionSource?, MigrationStage?, string?];

const grokRows: Row[] = [
  ["Bot Health Backstop", "Percy", "active", "Every hour, all week, about :20", ["20 * * * *"], "confirmed", "Checks every bot ran on time and flags failures.", "saved_prompt"],
  ["Brief sections prep", "Percy", "active", "Weekdays 6:12 AM", ["12 6 * * 1-5"], "confirmed", "Prepares the sections used by the provider morning briefs.", "saved_prompt"],
  ["Provider Morning Email", "Percy", "needs_check", "Weekdays 6:43 AM", ["43 6 * * 1-5"], "inferred", "Old provider morning email, replaced by the 6:30 AM briefs.", "saved_prompt", "grok_only", "Shows enabled but hasn't run since Oct 14. Keep off so providers don't get two briefs."],
  ["Early chat brief", "Morning Brief", "active", "Weekdays 5:30 AM", ["30 5 * * 1-5"], "inferred", "Early team-chat summary of overnight calls, texts and mail."],
  ["Provider morning briefs", "Morning Brief", "active", "Weekdays 6:30 AM", ["30 6 * * 1-5"], "inferred", "Per-provider brief of today's visits and staff tasks."],
  ["Mid-morning chat brief", "Morning Brief", "active", "Weekdays 8:50 AM", ["50 8 * * 1-5"], "inferred", "Mid-morning team-chat update on what's still open."],
  ["Callback watch", "Communications", "active", "Every day at :15 and :45, 7:15 AM to 9:45 PM", ["15,45 7-21 * * *"], "inferred", "Flags members still waiting for a call back."],
  ["Phone note drafts (all providers)", "Communications", "active", "Every 30 min, 7:00 AM to 8:30 PM, every day", ["*/30 7-20 * * *"], "confirmed", "Drafts phone notes from calls and pends them in Elation for provider signature."],
  ["After-hours check", "Communications", "active", "Weeknights every 15 min 5:30–9 PM, hourly 9 PM–7 AM; weekends every 15 min 8 AM–9 PM, hourly overnight", ["30,45 17 * * 1-5", "*/15 18-20 * * 1-5", "*/15 8-20 * * 0,6", "0 0-7,21-23 * * *"], "confirmed", "Acknowledges after-hours texts and missed calls per triage protocol."],
  ["After-hours missed calls to on-call", "Communications", "paused", "Was every 10 min, around the clock", ["*/10 * * * *"], "confirmed", "Forwarded after-hours missed calls to on-call; merged into After-hours check."],
  ["RC alerts (live)", "Communications", "paused", "Weekday daytime, plus a 5 PM summary", [], "not_confirmed", "RingCentral team-chat alerts."],
  ["Daily Hint contact sync", "Communications", "active", "Weekdays about 7:43 AM", ["43 7 * * 1-5"], "inferred", "Syncs Hint member contacts to the texting contact list."],
  ["Overnight sweep", "Communications", "needs_check", "Weekdays 5:45 AM; file due by 6:15 AM", ["45 5 * * 1-5"], "confirmed", "Writes the overnight file the Morning Brief reads.", "reconstructed", "grok_only", "Overnight file was last written Nov 27."],
  ["Text-response review sheet", "Communications", "active", "Nightly about 9:55 PM", ["55 21 * * *"], "inferred", "Nightly review sheet of the bot's text replies."],
  ["Self-scheduling texts (labs + booking confirmations)", "Communications", "active", "Weekdays 8 AM to 5 PM, several times an hour", [], "not_confirmed", "Sends lab self-scheduling and booking confirmation texts."],
  ["Routine order DMs", "Communications", "active", "Weekdays about 7:45 AM", ["45 7 * * 1-5"], "inferred", "Direct-messages staff about routine orders."],
  ["Daily Hint contact sync (old)", "Communication (old)", "paused", "Was weekdays 7:43 AM", ["43 7 * * 1-5"], "inferred", "Duplicate of the current Hint contact sync.", "reconstructed", "retired"],
  ["RC alerts test run", "Communication (old)", "paused", "Unknown", [], "not_confirmed", "Old test of RingCentral alerts.", "reconstructed", "retired"],
  ["After-Hours Inbox Morning Summary", "After-Hours Inbox", "paused", "Was daily 7:06 AM, weekends included", ["6 7 * * *"], "inferred", "Morning summary of the after-hours inbox; folded into the Early chat brief."],
  ["Friday weekend on-call handoff (original)", "Weekend Handoff", "paused", "Was Fridays 5:01 PM", ["1 17 * * 5"], "inferred", "Original weekend handoff; replaced by the End of Day version.", "reconstructed", "retired"],
  ["Open visit notes summary", "End of Day", "active", "Weekdays 7:00 AM", ["0 7 * * 1-5"], "inferred", "Lists open (unsigned) visit notes by provider."],
  ["Friday weekend on-call handoff", "End of Day", "active", "Fridays 5:01 PM", ["1 17 * * 5"], "inferred", "Weekend on-call handoff summary."],
  ["End of Day Report", "End Of Day Report", "active", "Weekdays: gathers 4:15 PM, sends about 4:35 PM", ["15 16 * * 1-5"], "inferred", "Daily PDF report of open items and voicemails."],
  ["Weekend ring-order check", "On Call", "active", "Thu and Fri 3:33 PM (acts when an on-call weekend starts that day)", ["33 15 * * 4,5"], "inferred", "Sets the RingCentral ring order for the on-call weekend."],
  ["Provider Route sync", "Clinic Schedule", "active", "Every 15 min: Mon–Thu 6:07 AM–7:52 PM; Fri 6:07 AM–5:22 PM; off weekends", ["7,22,37,52 6-19 * * 1-4", "7,22,37,52 6-16 * * 5", "7,22 17 * * 5"], "confirmed", "Syncs provider home-visit routes to Google Calendar."],
  ["Elation fax inbox filing", "Fax and Records Inbox", "active", "Hourly 8:33 AM to 8:33 PM, every day", ["33 8-20 * * *"], "inferred", "Categorises incoming faxes and pends them for provider review."],
  ["Refill check", "Meds and Results", "active", "Weekdays hourly ~8 AM–6 PM; weekends 7:52, 10:52 AM, 1:52, 4:52, 7:52 PM", ["8 8-18 * * 1-5", "52 7,10,13,16,19 * * 0,6"], "inferred", "Turns refill requests into unsigned Rx drafts."],
  ["Morning Rx drafts reports", "Meds and Results", "active", "Weekdays 5:06 AM and 8:06 AM", ["6 5,8 * * 1-5"], "inferred", "Reports open Rx drafts awaiting signature."],
  ["End-of-day open Rx drafts report", "Meds and Results", "active", "Weekdays 3:57 PM", ["57 15 * * 1-5"], "inferred", "End-of-day list of unsigned Rx drafts."],
  ["Results booking queue", "Meds and Results", "active", "Weekdays hourly, 8 AM to 5 PM", [], "not_confirmed", "Queues members who need a results visit booked."],
  ["Client-lab billing tally", "LabCorp Bot", "active", "Weekdays about 7:54 to 8:00 AM", [], "not_confirmed", "Tallies client-billed lab orders for Hint invoicing."],
  ["Boca chat order scan", "Quest Lab Bot", "paused", "Was weekdays every 30 min, 8:19 AM to 7:49 PM", ["19,49 8-19 * * 1-5"], "inferred", "Scanned the Boca team chat for Quest orders."],
  ["Chart message scan", "Quest Lab Bot", "paused", "Was every 5 min, 8:01 AM to 7:56 PM, every day", ["1-56/5 8-19 * * *"], "inferred", "Scanned chart messages for Quest orders."],
  ["Weekly bookkeeping review", "Finance", "active", "Mondays about 9 AM", ["0 9 * * 1"], "inferred", "Weekly bookkeeping review."],
  ["Care Captain monthly report", "Care Captain", "active", "Monthly on the 7th, 6:45 AM", ["45 6 7 * *"], "inferred", "Monthly care coordination report."],
  ["Front desk arrival check", "HR Bot", "paused", "Was weekday mornings, plus a Friday weekly summary", [], "not_confirmed", "Checked front desk phone log-in times."],
  ["Time-off tracker refresh", "HR Bot", "paused", "Was weekdays 7:13 AM", ["13 7 * * 1-5"], "inferred", "Refreshed the staff time-off tracker."],
  ["License renewal reminders", "HR Bot", "paused", "Was daily 8:23 AM", ["23 8 * * *"], "inferred", "Reminded staff of licence renewals (DEA renewed Nov 29)."],
];

const firebaseRows: Row[] = [
  ["RingCentral sync", "Firebase · Operations", "active", "Every 5 minutes", ["*/5 * * * *"], "confirmed", "Copies calls, texts, voicemail and fax details into Firebase. Read-only.", "code", "firebase_native"],
  ["Call recording saves", "Firebase · Operations", "active", "Runs after each sync, paced", [], "confirmed", "Saves call recordings privately, kept 6 years.", "code", "firebase_native"],
  ["Call transcription", "Firebase · Operations", "active", "Scheduled, a few recordings at a time", [], "confirmed", "Transcribes saved recordings, kept 6 years.", "code", "firebase_native"],
  ["Recording & transcript cleanup", "Firebase · Operations", "active", "Daily", [], "confirmed", "Removes recordings and transcripts older than 6 years.", "code", "firebase_native"],
  ["Portal member discovery", "Firebase · Portal", "active", "Scheduled", [], "confirmed", "Finds new Hint members for the portal (dry run, nothing created).", "code", "firebase_native"],
  ["Portal auto-invite", "Firebase · Portal", "paused", "Scheduled ticks", [], "confirmed", "Would send first portal invites; sending is held off.", "code", "firebase_native"],
  ["Portal records Recovery", "Firebase · Portal", "active", "Every 30 minutes", ["*/30 * * * *"], "confirmed", "Finishes loading member records after portal claims.", "code", "firebase_native"],
];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const toAutomation = (platform: Platform) => (r: Row): Automation => ({
  id: `${platform}-${slug(r[0])}`,
  name: r[0], bot: r[1], status: r[2], scheduleText: r[3], cron: r[4], cronConfidence: r[5],
  summary: r[6], instructionSource: r[7] ?? "reconstructed",
  migrationStage: r[8] ?? "grok_only", note: r[9], platform,
});

export const grokAutomations: Automation[] = grokRows.map(toAutomation("grok"));
export const firebaseAutomations: Automation[] = firebaseRows.map(toAutomation("firebase"));

export const onDemandBots = [
  { name: "Chart Detective", summary: "Chart reviews when you ask" },
  { name: "Second Listen", summary: "Call recording reviews when you ask; findings stay private to you" },
  { name: "Membership Desk", summary: "Billing and onboarding help when asked" },
];

// ---------- next-run calculation (America/New_York) ----------

function parseField(field: string, min: number, max: number): Set<number> {
  const out = new Set<number>();
  for (const part of field.split(",")) {
    const [range, stepStr] = part.split("/");
    const step = stepStr ? parseInt(stepStr, 10) : 1;
    let lo = min, hi = max;
    if (range !== "*") {
      const [a, b] = range.split("-").map((n) => parseInt(n, 10));
      lo = a; hi = b ?? (stepStr ? max : a);
    }
    for (let v = lo; v <= hi; v += step) out.add(v);
  }
  return out;
}

const nyFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York", hourCycle: "h23",
  year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", weekday: "short",
});
const DOW: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

function nyParts(d: Date) {
  const p: Record<string, string> = {};
  for (const x of nyFmt.formatToParts(d)) p[x.type] = x.value;
  return { minute: +p.minute, hour: +p.hour, day: +p.day, month: +p.month, dow: DOW[p.weekday] };
}

/** Next time (after `now`) any of the cron expressions fires, evaluated in New York time. */
export function nextRun(crons: string[], now: Date): Date | null {
  if (!crons.length) return null;
  const parsed = crons.map((c) => {
    const [m, h, dom, mon, dow] = c.trim().split(/\s+/);
    return {
      m: parseField(m, 0, 59), h: parseField(h, 0, 23), dom: parseField(dom, 1, 31),
      mon: parseField(mon, 1, 12), dow: parseField(dow, 0, 6), domAny: dom === "*", dowAny: dow === "*",
    };
  });
  let t = new Date(Math.floor(now.getTime() / 60000) * 60000 + 60000);
  const limit = now.getTime() + 400 * 24 * 3600 * 1000;
  while (t.getTime() < limit) {
    const p = nyParts(t);
    let hourOk = false;
    for (const c of parsed) {
      const dayOk = c.domAny || c.dowAny ? c.dom.has(p.day) && c.dow.has(p.dow) : c.dom.has(p.day) || c.dow.has(p.dow);
      if (!dayOk || !c.mon.has(p.month) || !c.h.has(p.hour)) continue;
      hourOk = true;
      if (c.m.has(p.minute)) return t;
    }
    t = new Date(t.getTime() + (hourOk ? 60000 : (60 - p.minute) * 60000));
  }
  return null;
}
