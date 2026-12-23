import { formatMoney, formatMoneyTotals } from "./money";
import { startOfDay, sumByCurrency, type CurrencyTotals } from "./reports";
import type { Occurrence } from "./types";

// What the Payments screens show around the raw occurrences: the headline sum, the urgency
// groups and the "3 days overdue" labels. Shared by the web dashboard and the mobile app.

const DAY_MS = 86_400_000;
// "This week" is the next five days on purpose, not the rest of the calendar week.
const WEEK_DAYS = 5;

// `filter` is "all", "personal", or a team id, like filterAssets.
export function filterByTeam<T extends { team_id: string | null }>(items: T[], filter: string): T[] {
  if (filter === "all") return items;
  if (filter === "personal") return items.filter((item) => !item.team_id);
  return items.filter((item) => item.team_id === filter);
}

// Whole days from today; rounding absorbs the hour a daylight saving change adds or removes.
export function daysUntil(due: Date, today: Date): number {
  return Math.round((startOfDay(due).getTime() - startOfDay(today).getTime()) / DAY_MS);
}

export type DueStatus = { kind: "date" | "today" | "tomorrow" } | { kind: "late"; days: number };

export function dueStatus(o: Occurrence, today: Date): DueStatus {
  if (o.isPaid) return { kind: "date" };
  const days = daysUntil(o.dueDate, today);
  if (days < 0) return { kind: "late", days: -days };
  if (days === 0) return { kind: "today" };
  if (days === 1) return { kind: "tomorrow" };
  return { kind: "date" };
}

export type UrgencyGroupId = "late" | "week" | "later" | "unpaid" | "due";

export interface UrgencyGroup {
  id: UrgencyGroupId;
  items: Occurrence[];
}

// The unpaid part of a month in the order it needs attention, and the paid part apart from it.
// Only the current month is split by urgency; a past month is all "unpaid", a future one all "due".
export function groupByUrgency(
  occurrences: Occurrence[],
  year: number,
  month: number, // 0-indexed
  today: Date
): { groups: UrgencyGroup[]; paid: Occurrence[] } {
  const open = occurrences.filter((o) => !o.isPaid);
  const paid = occurrences.filter((o) => o.isPaid);
  const offset = (year - today.getFullYear()) * 12 + month - today.getMonth();
  const days = (o: Occurrence) => daysUntil(o.dueDate, today);
  const groups: UrgencyGroup[] =
    offset !== 0
      ? [{ id: offset < 0 ? "unpaid" : "due", items: open }]
      : [
          { id: "late", items: open.filter((o) => days(o) < 0) },
          { id: "week", items: open.filter((o) => days(o) >= 0 && days(o) <= WEEK_DAYS) },
          { id: "later", items: open.filter((o) => days(o) > WEEK_DAYS) },
        ];
  return { groups: groups.filter((g) => g.items.length > 0), paid };
}

// A payment made in several currencies has one occurrence for each, and is still one payment.
export function countPayments(occurrences: Occurrence[]): number {
  return new Set(occurrences.map((o) => `${o.kind}-${o.sourceId}-${o.installmentIndex ?? o.period}`)).size;
}

export interface PaidSummary {
  currency: string; // the headline currency: lira when there is any, else the first one found
  left: number;
  paid: number;
  due: number;
  ratio: number; // paid share, 0 to 1: of `due` in one currency, of the payments with an amount in several
  // The other currencies, never converted.
  otherLeft: CurrencyTotals;
  otherPaid: CurrencyTotals;
  otherDue: CurrencyTotals;
  missing: number; // occurrences with no amount yet, so not in any sum
}

export function summarizePaid(occurrences: Occurrence[]): PaidSummary {
  const due = sumByCurrency(occurrences);
  const paid = sumByCurrency(occurrences.filter((o) => o.isPaid));
  const left = sumByCurrency(occurrences.filter((o) => !o.isPaid));
  const currency = "TRY" in due ? "TRY" : (Object.keys(due)[0] ?? "TRY");
  const { [currency]: mainLeft = 0, ...otherLeft } = left;
  const { [currency]: mainDue = 0, ...otherDue } = due;
  const { [currency]: mainPaid = 0, ...otherPaid } = paid;
  const known = occurrences.filter((o) => o.amount != null);
  const byCount = Object.keys(due).length > 1;
  return {
    currency,
    left: mainLeft,
    paid: mainPaid,
    due: mainDue,
    ratio: byCount ? countPayments(known.filter((o) => o.isPaid)) / countPayments(known) : mainDue ? mainPaid / mainDue : 0,
    otherLeft,
    otherPaid,
    otherDue,
    missing: occurrences.filter((o) => o.amount == null).length,
  };
}

// The headline as text. `otherLeft` stands apart because it is set smaller than `left`.
export function paidSummaryText(summary: PaidSummary, locale: string) {
  const withOther = (amount: number, others: CurrencyTotals) =>
    [formatMoney(amount, summary.currency, locale), formatMoneyTotals(others, locale)].filter(Boolean).join(" + ");
  return {
    left: formatMoney(summary.left, summary.currency, locale),
    otherLeft: formatMoneyTotals(summary.otherLeft, locale),
    paid: withOther(summary.paid, summary.otherPaid),
    due: withOther(summary.due, summary.otherDue),
  };
}
