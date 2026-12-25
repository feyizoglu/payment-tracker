import { effectiveAmountForMonth } from "@/lib/payments";
import type { supabaseAdmin } from "@/lib/supabase";
import type { RecurringEntry, RecurringPayment } from "@/types";

// A paid month without an amount of its own shows the series' one, so it has to store that before the
// series changes from `from` on. Returns the error message when a read or write fails.
export async function keepPaidAmounts(db: ReturnType<typeof supabaseAdmin>, id: string, before: RecurringPayment, from: string): Promise<string | null> {
  const { data, error } = await db
    .from("recurring_entries")
    .select("period, amount, amounts")
    .eq("recurring_id", id)
    .eq("is_paid", true)
    .gte("period", from);
  if (error) return error.message;
  const rows = ((data ?? []) as RecurringEntry[]).flatMap(({ period, amount, amounts }) => {
    const [year, month] = period.split("-").map(Number);
    const shown = amount == null && !amounts?.length ? effectiveAmountForMonth(before, year, month - 1) : null;
    return shown ? [{ recurring_id: id, period, amounts: [shown] }] : [];
  });
  if (rows.length === 0) return null;
  const { error: writeErr } = await db.from("recurring_entries").upsert(rows, { onConflict: "recurring_id,period" });
  return writeErr?.message ?? null;
}
