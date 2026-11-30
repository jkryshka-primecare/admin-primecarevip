import { describe, it, expect } from "vitest";
import { nextRun, grokAutomations } from "@/lib/automations";

// Report snapshot: Sun Nov 29 2026, 7:30 PM ET = Mon Nov 30 00:30 UTC.
const NOW = new Date("2026-11-30T00:30:00Z");
const fmt = (d: Date | null) =>
  d && d.toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

describe("nextRun", () => {
  it("hourly backstop runs tonight at 8:20 PM", () => {
    expect(fmt(nextRun(["20 * * * *"], NOW))).toBe("Sun, Nov 29, 8:20 PM");
  });
  it("weekday-only job skips to Monday", () => {
    expect(fmt(nextRun(["12 6 * * 1-5"], NOW))).toBe("Mon, Nov 30, 6:12 AM");
  });
  it("multi-cron refill check picks weekend 7:52 PM tonight", () => {
    expect(fmt(nextRun(["8 8-18 * * 1-5", "52 7,10,13,16,19 * * 0,6"], NOW))).toBe("Sun, Nov 29, 7:52 PM");
  });
  it("monthly report lands on the 7th", () => {
    expect(fmt(nextRun(["45 6 7 * *"], NOW))).toBe("Mon, Dec 7, 6:45 AM");
  });
  it("Friday handoff is Fri Dec 4", () => {
    expect(fmt(nextRun(["1 17 * * 5"], NOW))).toBe("Fri, Dec 4, 5:01 PM");
  });
  it("no schedule returns null", () => {
    expect(nextRun([], NOW)).toBeNull();
  });
});

describe("Grok inventory", () => {
  it("matches the report's counts (38 total, 25 active, 11 paused, 2 needs check)", () => {
    const c = (s: string) => grokAutomations.filter((a) => a.status === s).length;
    expect(grokAutomations.length).toBe(38);
    expect([c("active"), c("paused"), c("needs_check")]).toEqual([25, 11, 2]);
  });
});
