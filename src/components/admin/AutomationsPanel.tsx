import { useMemo, useState } from "react";
import { AlertTriangle, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Automation, AutomationStatus, MigrationStage, firebaseAutomations, grokAutomations, nextRun, onDemandBots,
} from "@/lib/automations";
import { cn } from "@/lib/utils";
import OpsHealthCard from "./OpsHealthCard";

const statusLabel: Record<AutomationStatus, string> = { active: "Active", paused: "Paused", needs_check: "Needs check" };
const statusClass: Record<AutomationStatus, string> = {
  active: "bg-success/15 text-success border-success/30",
  paused: "bg-muted text-muted-foreground border-border",
  needs_check: "bg-warning/15 text-warning border-warning/30",
};
const stageLabel: Record<MigrationStage, string> = {
  grok_only: "Grok only", shadow: "Running side by side", moved: "Moved", retired: "Retired", firebase_native: "Built in Firebase",
};
const confidenceLabel = { confirmed: "Time confirmed", inferred: "Time inferred", not_confirmed: "Time not confirmed" };
const sourceLabel = { saved_prompt: "Saved instructions", prompt_copy: "Prompt copy", reconstructed: "Rebuilt by Grok", code: "Our code" };

function formatNext(a: Automation, now: Date) {
  if (a.status === "paused") return "Paused";
  const d = nextRun(a.cron, now);
  if (!d) return "—";
  return d.toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-soft">
      <div className="text-2xl font-semibold text-foreground">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

function AutomationTable({ rows, now }: { rows: Automation[]; now: Date }) {
  if (!rows.length) return <p className="p-6 text-sm text-muted-foreground">No automations match these filters.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted-foreground">
          <tr className="border-b border-border">
            <th className="p-3 font-medium">Automation</th>
            <th className="p-3 font-medium">Status</th>
            <th className="p-3 font-medium">Schedule (ET)</th>
            <th className="p-3 font-medium">Next run</th>
            <th className="p-3 font-medium">Stage</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((a) => (
            <tr key={a.id} className="border-b border-border last:border-0 align-top">
              <td className="p-3 max-w-sm">
                <div className="font-medium text-foreground">{a.name}</div>
                <div className="text-xs text-muted-foreground">{a.bot}</div>
                <div className="mt-1 text-xs text-foreground/80">{a.summary}</div>
                {a.note && <div className="mt-1 text-xs text-warning">{a.note}</div>}
              </td>
              <td className="p-3"><Badge variant="outline" className={cn("whitespace-nowrap", statusClass[a.status])}>{statusLabel[a.status]}</Badge></td>
              <td className="p-3 max-w-xs">
                <div>{a.scheduleText}</div>
                <div className="mt-1 text-xs text-muted-foreground">{confidenceLabel[a.cronConfidence]} · {sourceLabel[a.instructionSource]}</div>
              </td>
              <td className="p-3 whitespace-nowrap font-mono text-xs">{formatNext(a, now)}</td>
              <td className="p-3 whitespace-nowrap text-xs">
                <div>{stageLabel[a.migrationStage]}</div>
                <div className="text-muted-foreground">{a.platform === "grok" ? "Grok" : "Firebase"}</div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const selectClass = "h-10 rounded-md border border-input bg-background px-3 text-sm";

export default function AutomationsPanel() {
  const now = useMemo(() => new Date(), []);
  const [q, setQ] = useState("");
  const [bot, setBot] = useState("all");
  const [status, setStatus] = useState("all");
  const [stage, setStage] = useState("all");

  const bots = useMemo(() => Array.from(new Set(grokAutomations.map((a) => a.bot))), []);
  const filtered = grokAutomations.filter((a) =>
    (bot === "all" || a.bot === bot) &&
    (status === "all" || a.status === status) &&
    (stage === "all" || a.migrationStage === stage) &&
    (!q || `${a.name} ${a.bot} ${a.summary}`.toLowerCase().includes(q.toLowerCase())),
  );
  const count = (s: AutomationStatus) => grokAutomations.filter((a) => a.status === s).length;
  const checks = grokAutomations.filter((a) => a.status === "needs_check");

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-card p-6 shadow-soft space-y-4">
        <div>
          <h2 className="text-2xl">Automations</h2>
          <p className="text-sm text-muted-foreground">
            Every scheduled routine, from Grok's report of Nov 29, 2026. Times are Eastern. This page is for reference only. It doesn't start or pause anything.
          </p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Stat label="Grok routines" value={grokAutomations.length} />
          <Stat label="Active" value={count("active")} />
          <Stat label="Paused" value={count("paused")} />
          <Stat label="Needs check" value={count("needs_check")} />
        </div>
        {checks.length > 0 && (
          <div className="rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm space-y-1">
            <div className="flex items-center gap-2 font-medium text-foreground"><AlertTriangle className="h-4 w-4 text-warning" />Needs a check</div>
            {checks.map((a) => <div key={a.id}><span className="font-medium">{a.name}:</span> {a.note}</div>)}
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          Only Percy's 3 routines come from Grok's saved instructions. Grok rebuilt the rest from its own messages, so "inferred" times are close but not exact.
        </p>
      </section>

      <section className="rounded-2xl border border-border bg-card shadow-soft">
        <div className="flex flex-wrap gap-2 p-4 border-b border-border">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input aria-label="Search automations" placeholder="Search automations..." value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
          </div>
          <select aria-label="Bot" className={selectClass} value={bot} onChange={(e) => setBot(e.target.value)}>
            <option value="all">All bots</option>
            {bots.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
          <select aria-label="Status" className={selectClass} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All statuses</option>
            <option value="active">Active</option><option value="paused">Paused</option><option value="needs_check">Needs check</option>
          </select>
          <select aria-label="Stage" className={selectClass} value={stage} onChange={(e) => setStage(e.target.value)}>
            <option value="all">All stages</option>
            <option value="grok_only">Grok only</option><option value="shadow">Running side by side</option>
            <option value="moved">Moved</option><option value="retired">Retired</option>
          </select>
        </div>
        <AutomationTable rows={filtered} now={now} />
      </section>

      <OpsHealthCard />

      <section className="rounded-2xl border border-border bg-card shadow-soft">
        <div className="p-4 border-b border-border">
          <h3 className="text-lg">Already running in Firebase</h3>
          <p className="text-xs text-muted-foreground">Automations we've built so far.</p>
        </div>
        <AutomationTable rows={firebaseAutomations} now={now} />
      </section>

      <section className="rounded-2xl border border-border bg-card p-4 shadow-soft">
        <h3 className="text-lg mb-2">On request</h3>
        <ul className="text-sm space-y-1">
          {onDemandBots.map((b) => <li key={b.name}><span className="font-medium">{b.name}</span>: <span className="text-muted-foreground">{b.summary}</span></li>)}
        </ul>
      </section>
    </div>
  );
}
