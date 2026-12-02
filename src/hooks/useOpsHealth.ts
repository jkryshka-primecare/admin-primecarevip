import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type OpsHealthStatus = "off" | "no_data" | "ok" | "late" | "failing";

export type OpsHealth = {
  id: string;
  label?: string;
  status?: OpsHealthStatus;
  everyMinutes?: number;
  lastRunAt?: string;
  lastSuccessAtMs?: number;
  lastFailureAtMs?: number;
  lastFailureCode?: string;
  consecutiveFailures?: number;
};

/** READ-ONLY: per-routine health written hourly by opsHealthTick (#648). PHI-free. */
export function useOpsHealth() {
  return useQuery({
    queryKey: ["ops_health"],
    refetchInterval: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("firestore-bridge", {
        body: { collection: "ops_health", limit: 50 },
      });
      if (error) throw new Error(error.message);
      if (data?.ok === false) throw new Error(data.error ?? "Could not read health");
      return (data?.data ?? []) as OpsHealth[];
    },
  });
}
