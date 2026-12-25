import { fromIsoDate, toIsoDate } from "./dates";
import { amountInput, parseAmount } from "./money";
import { effectiveAmountForMonth, effectiveDayForMonth } from "./payments";
import type { CurrencyAmount, Payment, RecurringPayment } from "./types";

// Pure form logic for the two "edit series" screens (an installment payment and a
// recurring reminder). Same split as payment-form.ts: the .tsx only renders and
// dispatches, everything decidable lives here so vitest can cover it.

export interface InstallmentSeriesState {
  name: string;
  amount: string;
  currency: string;
  bank: string; // '' = none
  shownBank: string; // the bank the form opened on
  totalInstallments: string;
}

export interface RecurringSeriesState {
  name: string;
  dayOfMonth: string;
  currency: string;
  bank: string; // '' = none
  shownBank: string; // the bank the form opened on
  endMonth: string; // 'yyyy-MM' | ''
  shownDay: number; // the day the form opened on
  amount: string; // the monthly amount, '' = none
  shownAmount: string; // the amount the form opened on
  shownCurrency: string; // the currency the form opened on
  amountFrom: string; // 'yyyy-MM-01', the month a new amount counts from
}

export interface SeriesMessages {
  fillRequired: string;
  amountPositive: string;
  installmentsRange: string;
  installmentsBelowPaid: string;
  dayRange: string;
}

export function installmentSeriesState(payment: Payment): InstallmentSeriesState {
  return {
    name: payment.name,
    amount: amountInput(payment.amount),
    currency: payment.currency ?? "TRY",
    bank: payment.bank ?? "",
    shownBank: payment.bank ?? "",
    totalInstallments: String(payment.total_installments),
  };
}

// The day a reminder falls on in a month, this one by default. "This and following" changes leave day_of_month as it was.
export function recurringDay(recurring: RecurringPayment, today = new Date()): number {
  return effectiveDayForMonth(recurring, today.getFullYear(), today.getMonth());
}

// The first month, this one by default, that a new monthly amount can count from: never before the
// series starts, and never one that is already paid.
function amountMonth(recurring: RecurringPayment, today: Date): string {
  const month = `${toIsoDate(today).slice(0, 7)}-01`;
  let from = month < recurring.start_month ? recurring.start_month : month;
  while (recurring.entries?.some((e) => e.period === from && e.is_paid)) {
    const [year, next] = from.split("-").map(Number);
    from = toIsoDate(new Date(year, next, 1));
  }
  return from;
}

// The monthly amount now, or the first one of a series that has not started.
export function recurringAmount(recurring: RecurringPayment, today = new Date()): CurrencyAmount | null {
  const [year, month] = amountMonth(recurring, today).split("-").map(Number);
  return effectiveAmountForMonth(recurring, year, month - 1);
}

// `period` ('yyyy-MM-01') is the month the form was opened from; without one it is this month.
export function recurringSeriesState(recurring: RecurringPayment, period = ""): RecurringSeriesState {
  const opened = fromIsoDate(period);
  const shownDay = recurringDay(recurring, opened);
  const monthly = recurringAmount(recurring, opened);
  const shownAmount = monthly ? amountInput(monthly.amount) : "";
  const shownCurrency = monthly?.currency ?? recurring.currency ?? "TRY";
  return {
    name: recurring.name,
    dayOfMonth: String(shownDay),
    shownDay,
    amount: shownAmount,
    shownAmount,
    amountFrom: amountMonth(recurring, opened),
    currency: shownCurrency,
    shownCurrency,
    bank: recurring.bank ?? "",
    shownBank: recurring.bank ?? "",
    // end_month is stored as a full 'yyyy-MM-01' date; the picker speaks 'yyyy-MM'.
    endMonth: recurring.end_month ? recurring.end_month.slice(0, 7) : "",
  };
}

// `paidInstallments` guards the same rule the web modal enforces: the series cannot
// shrink below what has already been paid off.
export function validateInstallmentSeries(
  state: InstallmentSeriesState,
  paidInstallments: number,
  messages: SeriesMessages
): string | null {
  if (!state.name.trim()) return messages.fillRequired;

  const amount = parseAmount(state.amount);
  if (!Number.isFinite(amount) || amount <= 0) return messages.amountPositive;

  const total = parseInt(state.totalInstallments, 10);
  if (!Number.isFinite(total) || total < 1 || total > 120) return messages.installmentsRange;
  if (total < paidInstallments) return messages.installmentsBelowPaid;

  return null;
}

export function validateRecurringSeries(
  state: RecurringSeriesState,
  messages: SeriesMessages
): string | null {
  if (!state.name.trim()) return messages.fillRequired;

  const day = parseInt(state.dayOfMonth, 10);
  if (!Number.isFinite(day) || day < 1 || day > 31) return messages.dayRange;
  if (state.amount.trim() && !(parseAmount(state.amount) > 0)) return messages.amountPositive;

  return null;
}

// Only a changed bank is sent; null clears it.
const bankPatch = ({ bank, shownBank }: { bank: string; shownBank: string }) => (bank === shownBank ? {} : { bank: bank || null });

export function installmentSeriesToBody(state: InstallmentSeriesState): Record<string, unknown> {
  return {
    name: state.name.trim(),
    amount: parseAmount(state.amount),
    currency: state.currency,
    ...bankPatch(state),
    total_installments: parseInt(state.totalInstallments, 10),
  };
}

function amountPatch(state: RecurringSeriesState): Record<string, unknown> {
  const read = (text: string) => (text.trim() ? parseAmount(text) : null);
  const amount = read(state.amount);
  if (amount === read(state.shownAmount) && (amount === null || state.currency === state.shownCurrency)) return {};
  return { amount, amount_currency: state.currency, amount_from: state.amountFrom };
}

// A new day is for the whole series, so it replaces the earlier "this and following" changes,
// coming ones included. A day left alone keeps them.
export function recurringSeriesToBody(state: RecurringSeriesState, recurring: RecurringPayment): Record<string, unknown> {
  const day = parseInt(state.dayOfMonth, 10);
  const dayEdited = day !== state.shownDay;
  return {
    name: state.name.trim(),
    day_of_month: dayEdited ? day : recurring.day_of_month,
    ...(dayEdited ? { day_changes: [] } : {}),
    ...amountPatch(state),
    currency: state.currency === state.shownCurrency ? recurring.currency : state.currency,
    ...bankPatch(state),
    // null (not undefined) so clearing the end month actually clears it server-side.
    end_month: state.endMonth || null,
  };
}
