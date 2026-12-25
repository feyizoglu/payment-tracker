import { effectiveAmountForMonth } from "@/lib/payments";
import type { supabaseAdmin } from "@/lib/supabase";
import type { RecurringEntry, RecurringPayment } from "@/types";

// A paid month without an amount of its own shows the series' one, so it has to store that before the
// series changes from `from` on. An empty list stores that it was paid without an amount. Returns the
// error message when a read or write fails. With `paidUntil`, only months marked paid up to that moment.
export async function keepPaidAmounts(
  db: ReturnType<typeof supabaseAdmin>,
  id: string,
  before: RecurringPayment,
  from: string,
  paidUntil?: string
): Promise<string | null> {
  const paid = db
    .from("recurring_entries")
    .select("period, amount, amounts")
    .eq("recurring_id", id)
    .eq("is_paid", true)
    .gte("period", from);
  const { data, error } = await (paidUntil ? paid.lte("paid_at", paidUntil) : paid);
  if (error) return error.message || "Could not read the paid months";
  const rows = ((data ?? []) as RecurringEntry[]).flatMap(({ period, amount, amounts }) => {
    const [year, month] = period.split("-").map(Number);
    if (amount != null || amounts != null) return [];
    const shown = effectiveAmountForMonth(before, year, month - 1);
    return [{ period, amounts: shown ? [{ ...shown, kept: true }] : [] }];
  });
  // Only where that still holds: the month may have been edited or marked unpaid since the read.
  const written = await Promise.all(
    rows.map(({ period, amounts }) =>
      db
        .from("recurring_entries")
        .update({ amounts })
        .eq("recurring_id", id)
        .eq("period", period)
        .eq("is_paid", true)
        .is("amount", null)
        .is("amounts", null)
    )
  );
  const failed = written.find((result) => result.error);
  return failed ? failed.error?.message || "Could not keep the paid months" : null;
}

// A month's older single amount has no currency of its own and shows the series' one, so it has to store
// that before the series moves to another currency. Returns the error message when a read or write fails.
export async function keepTypedCurrency(db: ReturnType<typeof supabaseAdmin>, id: string, currency: string): Promise<string | null> {
  const { data, error } = await db
    .from("recurring_entries")
    .select("period, amount")
    .eq("recurring_id", id)
    .not("amount", "is", null)
    .is("amounts", null);
  if (error) return error.message || "Could not read the typed amounts";
  const written = await Promise.all(
    ((data ?? []) as Pick<RecurringEntry, "period" | "amount">[]).map(({ period, amount }) =>
      db
        .from("recurring_entries")
        .update({ amounts: [{ currency, amount }], amount: null })
        .eq("recurring_id", id)
        .eq("period", period)
        .eq("amount", amount)
        .is("amounts", null)
    )
  );
  const failed = written.find((result) => result.error);
  return failed ? failed.error?.message || "Could not keep the typed amounts" : null;
}
