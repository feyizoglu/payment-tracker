import { effectiveAmountForMonth } from "@/lib/payments";
import { open, seal, whereEmpty, whereUnchanged } from "@/lib/sealed";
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
    .select("id, period, amount, amount_enc, amounts, amounts_enc")
    .eq("recurring_id", id)
    .eq("is_paid", true)
    .gte("period", from);
  const { data, error } = await (paidUntil ? paid.lte("paid_at", paidUntil) : paid);
  if (error) return error.message || "Could not read the paid months";
  const rows = (open(data ?? []) as Pick<RecurringEntry, "period" | "amount" | "amounts">[]).flatMap(({ period, amount, amounts }) => {
    const [year, month] = period.split("-").map(Number);
    if (amount != null || amounts != null) return [];
    const shown = effectiveAmountForMonth(before, year, month - 1);
    return [{ period, amounts: shown ? [{ ...shown, kept: true }] : [] }];
  });
  // Only where that still holds: the month may have been edited or marked unpaid since the read.
  const written = await Promise.all(
    rows.map(({ period, amounts }) =>
      whereEmpty(
        whereEmpty(
          db
            .from("recurring_entries")
            .update(seal("recurring_entries", { amounts }))
            .eq("recurring_id", id)
            .eq("period", period)
            .eq("is_paid", true),
          "amount"
        ),
        "amounts"
      )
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
    .select("id, period, amount, amount_enc, amounts, amounts_enc")
    .eq("recurring_id", id);
  if (error) return error.message || "Could not read the typed amounts";
  const typed = (data ?? []).flatMap((read) => {
    const { period, amount, amounts } = open(read) as Pick<RecurringEntry, "period" | "amount" | "amounts">;
    return amount != null && amounts == null ? [{ read, period, amount }] : [];
  });
  const written = await Promise.all(
    typed.map(({ read, period, amount }) =>
      whereEmpty(
        whereUnchanged(
          db
            .from("recurring_entries")
            .update(seal("recurring_entries", { amounts: [{ currency, amount }], amount: null }))
            .eq("recurring_id", id)
            .eq("period", period),
          "amount",
          read
        ),
        "amounts"
      )
    )
  );
  const failed = written.find((result) => result.error);
  return failed ? failed.error?.message || "Could not keep the typed amounts" : null;
}
