import type { EntryAmount, Occurrence, Payment, RecurringEntry, RecurringPayment } from "./types";

export interface MarkPaidRequest {
  url: string;
  method: "PATCH" | "PUT";
  body: Record<string, unknown>;
}

// Edits to the two lists a screen holds; each is a pure updater for setState.
export interface ListEdit {
  payments?: (payments: Payment[]) => Payment[];
  recurrings?: (recurrings: RecurringPayment[]) => RecurringPayment[];
}

export interface MarkPaidPlan {
  request: MarkPaidRequest;
  // Applied before the request is sent, so the tick shows at once.
  optimistic: ListEdit;
  // Records the row the server stored, once the request succeeds.
  confirmed: (reply: unknown) => ListEdit;
  // Puts back what `optimistic` replaced, when the request fails.
  rollback: ListEdit;
}

// Builds the API request that toggles an occurrence's paid state.
// Installments advance/rewind the parent payment's paid_installments count;
// recurring entries flip the per-period is_paid flag.
export function markPaidRequest(o: Occurrence): MarkPaidRequest {
  if (o.kind === "installment") {
    const idx = o.installmentIndex ?? 0;
    const paid_installments = o.isPaid ? idx : idx + 1;
    return { url: `/api/payments/${o.sourceId}`, method: "PATCH", body: { paid_installments } };
  }
  return {
    url: `/api/recurring/${o.sourceId}/entry`,
    method: "PUT",
    body: { period: o.period, is_paid: !o.isPaid },
  };
}

export function withPaidInstallments(payments: Payment[], paymentId: string, paid: number): Payment[] {
  return payments.map((p) => (p.id === paymentId ? { ...p, paid_installments: paid } : p));
}

export function withRecurringEntry(
  recurrings: RecurringPayment[],
  recurringId: string,
  entry: Partial<RecurringEntry> & Pick<RecurringEntry, "period">
): RecurringPayment[] {
  return recurrings.map((r) => {
    if (r.id !== recurringId) return r;
    const entries = r.entries ?? [];
    const existing = entries.find((e) => e.period === entry.period);
    const merged: RecurringEntry = existing
      ? { ...existing, ...entry }
      : {
          id: "",
          recurring_id: recurringId,
          amount: null,
          amounts: null,
          is_paid: false,
          paid_at: null,
          due_date: null,
          created_at: "",
          ...entry,
        };
    return {
      ...r,
      entries: existing ? entries.map((e) => (e === existing ? merged : e)) : [...entries, merged],
    };
  });
}

export function withoutRecurringEntry(
  recurrings: RecurringPayment[],
  recurringId: string,
  period: string
): RecurringPayment[] {
  return recurrings.map((r) =>
    r.id === recurringId && r.entries?.some((e) => e.period === period)
      ? { ...r, entries: r.entries.filter((e) => e.period !== period) }
      : r
  );
}

function planPaidCount(paymentId: string, paid: number): MarkPaidPlan {
  // Captured on the first run of the optimistic updater (React may call it twice).
  let previous: number | undefined;
  return {
    request: { url: `/api/payments/${paymentId}`, method: "PATCH", body: { paid_installments: paid } },
    optimistic: {
      payments: (p) => {
        previous ??= p.find((x) => x.id === paymentId)?.paid_installments;
        return withPaidInstallments(p, paymentId, paid);
      },
    },
    rollback: {
      payments: (p) => (previous === undefined ? p : withPaidInstallments(p, paymentId, previous)),
    },
    confirmed: (reply) => {
      const row = reply as Partial<Payment> | null;
      if (typeof row?.paid_installments !== "number") return {};
      const stored = row.paid_installments;
      return { payments: (p) => withPaidInstallments(p, paymentId, stored) };
    },
  };
}

// Takes back planMarkPaid(before). `before` is the occurrence as it was, `payments` the list as it
// was: ticking a later installment also ticks the ones before it, so the old count has to come
// from the payment, not from the occurrence.
export function planUndoPaid(before: Occurrence, payments: Payment[]): MarkPaidPlan {
  if (before.kind === "recurring") {
    // Marking the month unpaid dropped a kept amount, so it goes back along with the payment.
    const kept = before.isPaid && before.amountKept;
    const amounts = before.amount == null ? [] : [{ currency: before.currency, amount: before.amount, kept: true }];
    return planMarkPaid({ ...before, isPaid: !before.isPaid }, kept ? amounts : undefined);
  }
  const index = before.installmentIndex ?? 0;
  const count = payments.find((p) => p.id === before.sourceId)?.paid_installments ?? (before.isPaid ? index + 1 : index);
  return planPaidCount(before.sourceId, count);
}

export function planMarkPaid(o: Occurrence, kept?: EntryAmount[]): MarkPaidPlan {
  const request = markPaidRequest(o);
  if (kept) request.body.kept_amounts = kept;
  if (o.kind === "installment") return planPaidCount(o.sourceId, request.body.paid_installments as number);
  const isPaid = !o.isPaid;
  const period = o.period!;
  let captured = false;
  let previous: RecurringEntry | undefined;
  return {
    request,
    optimistic: {
      recurrings: (r) => {
        if (!captured) {
          captured = true;
          previous = r.find((x) => x.id === o.sourceId)?.entries?.find((e) => e.period === period);
        }
        return withRecurringEntry(r, o.sourceId, {
          period,
          is_paid: isPaid,
          paid_at: isPaid ? new Date().toISOString() : null,
          ...(kept ? { amounts: kept } : {}),
        });
      },
    },
    rollback: {
      recurrings: (r) => {
        if (!captured) return r;
        return previous ? withRecurringEntry(r, o.sourceId, previous) : withoutRecurringEntry(r, o.sourceId, period);
      },
    },
    confirmed: (reply) => {
      const entry = reply as RecurringEntry | null;
      if (!entry || entry.period !== o.period) return {};
      return { recurrings: (r) => withRecurringEntry(r, o.sourceId, entry) };
    },
  };
}

// An open dialog keeps the payment as it was when it opened, so what is being typed stays put. Only
// whether it is paid follows the lists: a refused tick is taken back there while the dialog is open.
export function withPaidState<T extends { occurrence: Occurrence; lines: Occurrence[]; payment?: Payment }>(
  opened: T,
  payments: Payment[],
  recurrings: RecurringPayment[]
): T {
  const { occurrence: o, lines, payment } = opened;
  let isPaid: boolean;
  let nextPayment = payment;
  if (o.kind === "installment") {
    const count = payments.find((p) => p.id === o.sourceId)?.paid_installments;
    if (count === undefined) return opened;
    isPaid = (o.installmentIndex ?? 0) < count;
    if (payment && payment.paid_installments !== count) nextPayment = { ...payment, paid_installments: count };
  } else {
    const series = recurrings.find((r) => r.id === o.sourceId);
    if (!series) return opened;
    isPaid = series.entries?.find((e) => e.period === o.period)?.is_paid ?? false;
  }
  if (isPaid === o.isPaid && nextPayment === payment) return opened;
  return { ...opened, occurrence: { ...o, isPaid }, lines: lines.map((line) => ({ ...line, isPaid })), payment: nextPayment };
}
