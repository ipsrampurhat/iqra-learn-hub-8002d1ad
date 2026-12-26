import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { todayIso } from "@/lib/fees";

let lastRun = "";

/** Creates any missing monthly bills (admission month to this month) for active students. */
export async function ensureMonthlyBills() {
  const { data, error } = await supabase.rpc("ensure_monthly_bills");
  if (error) throw error;
  return Number(data ?? 0);
}

/**
 * Fills in missing monthly bills when fee staff open a fees screen.
 * Runs once per day per browser tab; the database skips bills that already exist.
 */
export function useAutoBills() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const allowed = can("fees.manage");
  useEffect(() => {
    if (!allowed) return;
    const today = todayIso();
    if (lastRun === today) return;
    lastRun = today;
    ensureMonthlyBills()
      .then((made) => {
        if (made > 0) {
          void queryClient.invalidateQueries({ queryKey: ["fee_invoices"] });
          void queryClient.invalidateQueries({ queryKey: ["fee_invoices_student"] });
        }
      })
      .catch(() => {
        lastRun = "";
      });
  }, [allowed, queryClient]);
}
