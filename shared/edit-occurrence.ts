import type { Occurrence, CurrencyAmount, Payment } from "./types";
import { isPureDayChange } from "./payments";

// The new amount of a month whose series has a monthly one, when that could take the new amount over:
// null for an amount left alone, the monthly one itself, or one the series cannot hold (other or several currencies).
function changedMonthlyAmount(o: Occurrence, amounts: CurrencyAmount[] | null): number | null {
  if (!o.seriesAmount || amounts?.length !== 1) return null;
  const [{ currency, amount }] = amounts;
  if (currency !== o.seriesAmount.currency || amount === o.seriesAmount.amount) return null;
  return amount !== o.amount || currency !== o.currency ? amount : null;
}

// Whether the amount goes along when the edit holds for the following occurrences too; else only the day does.
export function amountGoesForward(o: Occurrence, amounts: CurrencyAmount[] | null): boolean {
  return changedMonthlyAmount(o, amounts) !== null;
}

// Whether an edit can also hold for the following occurrences. A date moved to another month cannot.
// `amounts` is what would be saved, null while it cannot be.
export function canApplyForward(o: Occurrence, date: string, initialDate: string, amounts: CurrencyAmount[] | null): boolean {
  return isPureDayChange(date, initialDate) || (date === initialDate && amountGoesForward(o, amounts));
}

// Transport builder for the occurrence edit modal. It maps an occurrence edit to the
// API endpoint + request body. Shared by web and mobile: both clients talk to the same
// /api/* routes, so the mapping lives here rather than being duplicated per platform.
//
// `scope: "forward"` targets this and every following occurrence, but only where
// canApplyForward allows it and never on reset; otherwise the edit stays scoped to this one
// occurrence. A date left alone is not stored as this occurrence's own, or a later change of
// the series' day would skip it. The recurring route keeps the stored date when none is sent;
// the installment route replaces the whole override, so the stored one is sent back, and
// `payment` is needed to know it. Amounts must already be validated by the caller.
export function decideEditSubmit(params: {
  occurrence: Occurrence;
  payment?: Payment; // the plan of an installment
  reset: boolean;
  scope: "one" | "forward";
  date: string; // 'yyyy-MM-dd' | ''
  initialDate: string; // original 'yyyy-MM-dd'
  amounts: CurrencyAmount[];
}): { url: string; body: Record<string, unknown> } {
  const { occurrence, payment, reset, scope, date, initialDate, amounts } = params;
  const isRecurring = occurrence.kind === "recurring";
  // An amount left alone is not sent for a month without one of its own, nor for a kept amount: as a
  // typed one it would no longer end with the payment. The month may also hold more by now than an open
  // form knows, and an empty list would erase that.
  const [line] = amounts;
  const blank = !line && (occurrence.amount == null || !!occurrence.amountFromSeries);
  const keptAlone = occurrence.amountKept && amounts.length === 1 && line.amount === occurrence.amount && line.currency === occurrence.currency;
  const amountPart = isRecurring && (blank || keptAlone) ? {} : { amounts };
  const forward = !reset && scope === "forward" && canApplyForward(occurrence, date, initialDate, amounts);

  let body: Record<string, unknown>;
  if (reset) {
    // Recurring "Reset day" clears only the date override; installment reset removes
    // the whole override.
    body = isRecurring
      ? { period: occurrence.period, due_date: null }
      : { installment_index: occurrence.installmentIndex, due_date: null, amount: null };
  } else if (forward) {
    const day = Number(date.slice(8, 10)); // day-of-month from the picked date
    const amount = changedMonthlyAmount(occurrence, amounts);
    body = isRecurring
      ? { period: occurrence.period, ...(date === initialDate ? {} : { day }), ...(amount === null ? amountPart : { amount, amount_currency: line.currency }) }
      : { from_installment_index: occurrence.installmentIndex, day, amounts };
  } else {
    const moved = date !== initialDate;
    if (isRecurring) {
      body = { period: occurrence.period, ...(moved ? { due_date: date || null } : {}), ...amountPart };
    } else {
      const stored = payment?.overrides?.find((ov) => ov.installment_index === occurrence.installmentIndex);
      const due_date = moved || !payment ? date || null : (stored?.due_date ?? null);
      body = { installment_index: occurrence.installmentIndex, due_date, amounts };
    }
  }

  const url = isRecurring
    ? `/api/recurring/${occurrence.sourceId}/${forward ? "day-forward" : "entry"}`
    : `/api/payments/${occurrence.sourceId}/${forward ? "day-forward" : "override"}`;

  return { url, body };
}
