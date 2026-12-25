import { amountInput, parseAmount } from "./money";
import { entryLines } from "./payments";
import type { CurrencyAmount, Occurrence, Payment, RecurringPayment } from "./types";

// The amount lines of the full "edit this one" form, shared by the web modal and the mobile screen.
// Which request a save becomes is decided in edit-occurrence.ts.

export interface AmountLine {
  currency: string;
  amount: string; // kept as typed text; parsed on submit
}

// Current amount lines for an installment occurrence: an existing multi-currency
// override wins, then a legacy single-amount override, then the series default.
export function installmentInitialAmounts(occurrence: Occurrence, payments: Payment[]): CurrencyAmount[] {
  const payment = payments.find((p) => p.id === occurrence.sourceId);
  if (!payment) return [{ currency: occurrence.currency ?? "TRY", amount: occurrence.amount ?? 0 }];

  const override = payment.overrides?.find((ov) => ov.installment_index === occurrence.installmentIndex);
  if (override?.amounts && override.amounts.length > 0) return override.amounts;
  if (override?.amount != null) return [{ currency: payment.currency ?? "TRY", amount: override.amount }];

  const perInstallment = payment.amount / payment.total_installments;
  return [{ currency: payment.currency ?? "TRY", amount: Number(perInstallment.toFixed(2)) }];
}

// Same for a recurring occurrence's month. A series without a monthly amount falls back to a blank
// line (0) for the user to fill in.
export function recurringInitialAmounts(
  occurrence: Occurrence,
  recurrings: RecurringPayment[]
): CurrencyAmount[] {
  const recurring = recurrings.find((r) => r.id === occurrence.sourceId);
  const entry = recurring?.entries?.find((e) => e.period === occurrence.period);

  const lines = entryLines(entry);
  if (lines?.length) return lines;
  if (entry?.amount != null) {
    return [{ currency: recurring?.currency ?? occurrence.currency ?? "TRY", amount: entry.amount }];
  }
  if (occurrence.amountFromSeries && occurrence.seriesAmount) return [occurrence.seriesAmount];
  return [{ currency: occurrence.seriesAmount?.currency ?? recurring?.currency ?? occurrence.currency ?? "TRY", amount: 0 }];
}

export function initialAmountLines(
  occurrence: Occurrence,
  payments: Payment[],
  recurrings: RecurringPayment[]
): AmountLine[] {
  const amounts =
    occurrence.kind === "recurring"
      ? recurringInitialAmounts(occurrence, recurrings)
      : installmentInitialAmounts(occurrence, payments);

  // A zero seeds an empty field rather than a literal "0" the user has to clear.
  return amounts.map((a) => ({ currency: a.currency, amount: a.amount ? amountInput(a.amount) : "" }));
}

// What was typed in the short form before the full one was opened from it.
export interface EditDraft {
  date: string; // 'yyyy-MM-dd'
  amount?: string; // only when it was changed
  scope?: "one" | "forward";
}

export function withDraft(lines: AmountLine[], draft?: EditDraft): AmountLine[] {
  const { amount } = draft ?? {};
  return amount === undefined ? lines : lines.map((line, i) => (i === 0 ? { ...line, amount } : line));
}

// Blank rows are dropped; anything else must be a positive number. Returns null on the
// first invalid row so the caller can show its own message.
export function parseAmountLines(lines: AmountLine[]): CurrencyAmount[] | null {
  const amounts: CurrencyAmount[] = [];
  for (const line of lines) {
    if (line.amount.trim() === "") continue;
    const value = parseAmount(line.amount);
    if (!Number.isFinite(value) || value <= 0) return null;
    amounts.push({ currency: line.currency, amount: value });
  }
  return amounts;
}

// An instalment without its own amount follows the plan's total, a month without one the series' monthly amount.
function hasOwnAmount(occurrence: Occurrence, payment?: Payment): boolean {
  if (occurrence.kind === "recurring") return !occurrence.amountFromSeries;
  const override = payment?.overrides?.find((ov) => ov.installment_index === occurrence.installmentIndex);
  return !!override?.amounts?.length || override?.amount != null;
}

// An amount equal to the series' own is not stored on the month, or a later raise would skip it. A month
// that is blank although the series has an amount was paid without one: there it is stored as typed.
function followsSeries({ amount, seriesAmount: series }: Occurrence, amounts: CurrencyAmount[] | null): boolean {
  return !!series && amount != null && amounts?.length === 1 && amounts[0].amount === series.amount && amounts[0].currency === series.currency;
}

// What the full form saves. The amount of the plan or series it was filled with is only stored once it
// is changed, or a later change of that amount would skip this occurrence. Null on an invalid row.
export function formAmounts(params: {
  occurrence: Occurrence;
  payment?: Payment;
  lines: AmountLine[];
  initialLines: AmountLine[];
}): CurrencyAmount[] | null {
  const { occurrence, payment, lines, initialLines } = params;
  const filled = (rows: AmountLine[]) => rows.filter((row) => row.amount.trim() !== "");
  const before = filled(initialLines);
  const after = filled(lines);
  const untouched =
    after.length === before.length && after.every((line, i) => parseAmount(line.amount) === parseAmount(before[i].amount) && line.currency === before[i].currency);
  // A blank month would silently show the series' amount again.
  if ((occurrence.amountFromSeries || (occurrence.amountKept && occurrence.amount != null)) && after.length === 0) return null;
  const amounts = parseAmountLines(lines);
  return (untouched && !hasOwnAmount(occurrence, payment)) || followsSeries(occurrence, amounts) ? [] : amounts;
}

// What the short form saves: one amount as typed. Its field shows two decimals, so an amount left
// alone is taken from the stored one, and an occurrence without its own amount keeps following its
// plan or series. A month without an amount can still move to another day.
// Returns null when the amount cannot be used.
export function quickEditAmounts(params: {
  occurrence: Occurrence;
  payment?: Payment;
  text: string;
  initialText: string;
  moved: boolean;
}): CurrencyAmount[] | null {
  const { occurrence, payment, text, initialText, moved } = params;
  if (occurrence.amount == null && text.trim() === "") return moved ? [] : null;
  if (occurrence.amount != null && (text === initialText || parseAmount(text) === occurrence.amount)) {
    return hasOwnAmount(occurrence, payment) ? [{ currency: occurrence.currency, amount: occurrence.amount }] : [];
  }
  const amount = parseAmount(text);
  const amounts = [{ currency: occurrence.currency, amount }];
  if (followsSeries(occurrence, amounts)) return [];
  return amount > 0 ? amounts : null;
}
