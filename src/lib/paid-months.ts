import { effectiveAmountForMonth } from "@/lib/payments";
import type { supabaseAdmin } from "@/lib/supabase";
import type { RecurringEntry, RecurringPayment } from "@/types";

// A paid month without an amount of its own shows the series' one, so it has to store that before the
// series changes from `from` on. An empty list stores that it was paid without an amount. Returns the error message when a read or write fails.
export async function keepPaidAmounts(db: ReturnType<typeof supabaseAdmin>, id: string, before: RecurringPayment, from: string): Promise<string | null> {
  const { data, error } = await db
    .from("recurring_entries")
    .select("period, amount, amounts")
    .eq("recurring_id", id)
    .eq("is_paid", true)
    .gte("period", from);
  if (error) return error.message || "Could not read the paid months";
  const rows = ((data ?? []) as RecurringEntry[]).flatMap(({ period, amount, amounts }) => {
    const [year, month] = period.split("-").map(Number);
    if (amount != null || amounts != null) return [];
    const shown = effectiveAmountForMonth(before, year, month - 1);
    return [{ recurring_id: id, period, amounts: shown ? [shown] : [] }];
  });
  if (rows.length === 0) return null;
  const { error: writeErr } = await db.from("recurring_entries").upsert(rows, { onConflict: "recurring_id,period" });
  return writeErr ? writeErr.message || "Could not keep the paid months" : null;
}
