import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type OpsCollection = "ops_briefs" | "ops_tasks" | "ops_drafts" | "ops_backstop";
export type OpsRecord = Record<string, unknown> & { id: string };

const friendly: Record<string, string> = {
  OPS_BRIDGE_NOT_DEPLOYED: "The portal side of Operations isn't live yet. It goes live when the portal change is merged and deployed.",
  OPS_BRIDGE_UNREACHABLE: "Couldn't reach the portal. Try again in a minute.",
  OPS_PERMISSION_DENIED: "Only admins can open Operations.",
  OPS_NOT_FOUND: "That record no longer exists.",
  OPS_BAD_TRANSITION: "Someone already changed this. Refresh to see the latest.",
};

/** Calls the ops-records function; every call is audited on the portal side. */
async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("ops-records", { body });
  let payload = data;
  if (error) {
    try { payload = await (error as { context?: Response }).context?.json(); } catch { payload = null; }
  }
  if (!payload || payload.ok === false) {
    const code = typeof payload?.error === "string" ? payload.error : "";
    throw new Error(friendly[code] ?? (code || error?.message || "Something went wrong"));
  }
  return payload;
}

export function useOpsRecords(collection: OpsCollection) {
  return useQuery({
    queryKey: ["ops_records", collection],
    retry: false,
    queryFn: async () => ((await call({ action: "read", collection, limit: 50 })).records ?? []) as OpsRecord[],
  });
}

export function useOpsAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { action: "task_status"; taskId: string; status: "open" | "done" | "dismissed" } | { action: "draft_move"; draftId: string; to: "approved" | "rejected" | "cancelled" }) => call(body),
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ["ops_records", v.action === "task_status" ? "ops_tasks" : "ops_drafts"] }),
  });
}
