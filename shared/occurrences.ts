import type { Occurrence } from "./types";

export { markPaidRequest, type MarkPaidRequest } from "./mark-paid";

// A stable React key — unique across a payment's installment lines, a recurring
// payment's periods, and multi-currency lines that share a due date.
export function occurrenceKey(o: Occurrence): string {
  return `${o.kind}-${o.sourceId}-${o.installmentIndex ?? o.period}-${o.currency}`;
}

// Changes under the same key overwrite each other on the server, so they go one at a time: every
// tick of an instalment plan stores its paid count, a reminder is stored month by month.
export function savingKey(o: Occurrence): string {
  return o.kind === "installment" ? `installment-${o.sourceId}` : `recurring-${o.sourceId}-${o.period}`;
}

// Short type badge: the caller's "monthly" label for a recurring reminder, else the
// 1-indexed installment position "N/M" (e.g. index 2 of 12 -> "3/12"). The label is a
// parameter because this is a pure function — it cannot read the dictionary itself.
export function occurrenceTypeBadge(o: Occurrence, monthlyLabel: string): string {
  if (o.kind === "recurring") return monthlyLabel;
  return `${(o.installmentIndex ?? 0) + 1}/${o.totalInstallments ?? "?"}`;
}

// Canonical per-day bucket key (local time). Single source of truth so the
// calendar view and groupOccurrencesByDay can't drift apart.
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export interface DayGroup {
  key: string;
  date: Date;
  items: Occurrence[];
}

// Groups occurrences by calendar day (local time), ascending by date. Input
// order within a day is preserved (getOccurrencesForMonth already sorts).
export function groupOccurrencesByDay(occurrences: Occurrence[]): DayGroup[] {
  const map = new Map<string, DayGroup>();
  for (const o of occurrences) {
    const d = o.dueDate;
    const key = dayKey(d);
    let group = map.get(key);
    if (!group) {
      group = { key, date: new Date(d.getFullYear(), d.getMonth(), d.getDate()), items: [] };
      map.set(key, group);
    }
    group.items.push(o);
  }
  return [...map.values()].sort((a, b) => a.date.getTime() - b.date.getTime());
}

export interface MonthGroup {
  key: string;
  year: number;
  month: number; // 0-indexed
  items: Occurrence[];
}

// Splits a date-ascending list at the month boundaries.
export function groupOccurrencesByMonth(occurrences: Occurrence[]): MonthGroup[] {
  const groups: MonthGroup[] = [];
  for (const o of occurrences) {
    const year = o.dueDate.getFullYear();
    const month = o.dueDate.getMonth();
    const last = groups.at(-1);
    if (last?.year === year && last.month === month) last.items.push(o);
    else groups.push({ key: `${year}-${month}`, year, month, items: [o] });
  }
  return groups;
}
