import { useState } from "react";
import { ClipboardList } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { OpsCollection, OpsRecord, useOpsAction, useOpsRecords } from "@/hooks/useOpsRecords";
import { cn } from "@/lib/utils";

const sections: { id: OpsCollection; label: string; hint: string }[] = [
  { id: "ops_briefs", label: "Briefs", hint: "Reports each routine writes after it runs." },
  { id: "ops_tasks", label: "Tasks", hint: "Follow-ups for staff. Mark done or dismiss." },
  { id: "ops_drafts", label: "Drafts", hint: "Messages waiting for approval. Approving never sends anything yet." },
  { id: "ops_backstop", label: "Failed runs", hint: "Routine runs that failed and are being held for a retry." },
];

const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const fmt = (ms: unknown) =>
  typeof ms === "number"
    ? new Date(ms).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
    : "—";

function Row({ kind, r }: { kind: OpsCollection; r: OpsRecord }) {
  const act = useOpsAction();
  const run = (body: Parameters<typeof act.mutate>[0], done: string) =>
    act.mutate(body, { onSuccess: () => toast.success(done), onError: (e) => toast.error((e as Error).message) });
  const status = str(r.status);
  const title = str(r.title) || str(r.subject) || str(r.routine) || r.id;
  const when = r.updatedAtMs ?? r.lastFailureAtMs ?? r.createdAtMs;
  const text = str(r.body) || str(r.detail);
  return (
    <li className="p-4 space-y-2">
      <div className="flex flex-wrap items-start gap-2">
        <div className="flex-1 min-w-[220px]">
          <div className="font-medium text-foreground">{title}</div>
          <div className="text-xs text-muted-foreground">
            {str(r.routine)} · {fmt(when)}
            {r.patientId ? <> · Chart {str(r.patientId)}</> : null}
            {kind === "ops_drafts" && r.channel ? <> · {str(r.channel).replace("_", " ")}</> : null}
            {kind === "ops_backstop" && r.failureCode ? <> · {str(r.failureCode)}</> : null}
          </div>
        </div>
        {status && <Badge variant="outline">{status.replace("_", " ")}</Badge>}
      </div>
      {text && <p className="text-sm text-foreground/90 whitespace-pre-wrap line-clamp-6">{text}</p>}
      {kind === "ops_tasks" && (
        <div className="flex gap-2">
          {status !== "done" && <Button size="sm" disabled={act.isPending} onClick={() => run({ action: "task_status", taskId: r.id, status: "done" }, "Marked done")}>Mark done</Button>}
          {status === "open" && <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => run({ action: "task_status", taskId: r.id, status: "dismissed" }, "Dismissed")}>Dismiss</Button>}
          {status !== "open" && <Button size="sm" variant="ghost" disabled={act.isPending} onClick={() => run({ action: "task_status", taskId: r.id, status: "open" }, "Reopened")}>Reopen</Button>}
        </div>
      )}
      {kind === "ops_drafts" && status === "pending_approval" && (
        <div className="flex gap-2">
          <Button size="sm" disabled={act.isPending} onClick={() => run({ action: "draft_move", draftId: r.id, to: "approved" }, "Approved. Nothing was sent.")}>Approve</Button>
          <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => run({ action: "draft_move", draftId: r.id, to: "rejected" }, "Rejected")}>Reject</Button>
        </div>
      )}
    </li>
  );
}

export default function OperationsPanel() {
  const [tab, setTab] = useState<OpsCollection>("ops_briefs");
  const { data, isLoading, error, refetch, isFetching } = useOpsRecords(tab);
  const s = sections.find((x) => x.id === tab)!;
  return (
    <section className="rounded-2xl border border-border bg-card shadow-soft">
      <div className="p-4 border-b border-border space-y-3">
        <div className="flex items-center gap-2">
          <h3 className="text-lg flex items-center gap-2 flex-1"><ClipboardList className="h-4 w-4 text-accent" />Operations</h3>
          <Button size="sm" variant="ghost" onClick={() => refetch()} disabled={isFetching}>Refresh</Button>
        </div>
        <div className="flex flex-wrap gap-1">
          {sections.map((x) => (
            <button key={x.id} onClick={() => setTab(x.id)}
              className={cn("px-3 py-1 rounded-full text-xs font-medium", tab === x.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}>
              {x.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{s.hint} Every view and change is logged. Times are Eastern.</p>
      </div>
      {isLoading && <p className="p-4 text-sm text-muted-foreground">Loading…</p>}
      {error && <p className="p-4 text-sm text-destructive">{(error as Error).message}</p>}
      {data && !data.length && <p className="p-4 text-sm text-muted-foreground">Nothing here yet.</p>}
      {data && data.length > 0 && <ul className="divide-y divide-border">{data.map((r) => <Row key={r.id} kind={tab} r={r} />)}</ul>}
    </section>
  );
}
