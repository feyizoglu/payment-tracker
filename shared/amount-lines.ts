import { amountInput, parseAmount } from "./money";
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

// Same for a recurring occurrence's month. Reminders carry no default amount, so the
// fallback line is blank (0) for the user to fill in.
export function recurringInitialAmounts(
  occurrence: Occurrence,
  recurrings: RecurringPayment[]
): CurrencyAmount[] {
  const recurring = recurrings.find((r) => r.id === occurrence.sourceId);
  const entry = recurring?.entries?.find((e) => e.period === occurrence.period);

  if (entry?.amounts && entry.amounts.length > 0) return entry.amounts;
  if (entry?.amount != null) {
    return [{ currency: recurring?.currency ?? occurrence.currency ?? "TRY", amount: entry.amount }];
  }
  return [{ currency: recurring?.currency ?? occurrence.currency ?? "TRY", amount: 0 }];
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
