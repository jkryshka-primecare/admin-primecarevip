import { Activity } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { OpsHealthStatus, useOpsHealth } from "@/hooks/useOpsHealth";
import { cn } from "@/lib/utils";

const label: Record<OpsHealthStatus, string> = { ok: "Working", late: "Late", failing: "Failing", off: "Off", no_data: "No data yet" };
const cls: Record<OpsHealthStatus, string> = {
  ok: "bg-success/15 text-success border-success/30",
  late: "bg-warning/15 text-warning border-warning/30",
  failing: "bg-destructive/15 text-destructive border-destructive/30",
  off: "bg-muted text-muted-foreground border-border",
  no_data: "bg-muted text-muted-foreground border-border",
};
const failureText: Record<string, string> = {
  GMAIL_DELEGATION_DENIED: "Google is refusing access to info@/care@. The Workspace admin grant needs checking.",
  RC_UNREACHABLE: "RingCentral didn't answer.",
};

const fmt = (ms?: number | string) =>
  ms ? new Date(ms).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "—";

export default function OpsHealthCard() {
  const { data, isLoading, error } = useOpsHealth();
  return (
    <section className="rounded-2xl border border-border bg-card shadow-soft">
      <div className="p-4 border-b border-border">
        <h3 className="text-lg flex items-center gap-2"><Activity className="h-4 w-4 text-accent" />Live health</h3>
        <p className="text-xs text-muted-foreground">Checked every hour. Refreshes every 5 minutes. Times are Eastern.</p>
      </div>
      {isLoading && <p className="p-4 text-sm text-muted-foreground">Loading…</p>}
      {error && <p className="p-4 text-sm text-destructive">Couldn't load live health: {(error as Error).message}</p>}
      {data && !data.length && <p className="p-4 text-sm text-muted-foreground">No health results yet.</p>}
      {data && data.length > 0 && (
        <ul className="divide-y divide-border">
          {data.map((h) => {
            const s = h.status ?? "no_data";
            return (
              <li key={h.id} className="p-4 flex flex-wrap items-start gap-3">
                <div className="flex-1 min-w-[220px]">
                  <div className="font-medium text-foreground">{h.label ?? h.id}</div>
                  <div className="text-xs text-muted-foreground">Last run {fmt(h.lastRunAt)} · Last success {fmt(h.lastSuccessAtMs)}</div>
                  {s === "failing" && (
                    <div className="mt-1 text-xs text-destructive">
                      {failureText[h.lastFailureCode ?? ""] ?? h.lastFailureCode} {h.consecutiveFailures ? `${h.consecutiveFailures} failed runs in a row.` : ""}
                    </div>
                  )}
                </div>
                <Badge variant="outline" className={cn("whitespace-nowrap", cls[s])}>{label[s]}</Badge>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
