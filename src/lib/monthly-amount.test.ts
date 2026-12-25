import { describe, expect, it } from "vitest";
import { formAmounts, initialAmountLines, quickEditAmounts } from "@/lib/amount-lines";
import { canApplyForward, decideEditSubmit } from "@/lib/edit-occurrence";
import { readMonthlyAmount } from "@/lib/monthly-amount";
import { effectiveAmountForMonth, getOccurrencesInRange, recurringOccurrenceForMonth, setAmountFrom } from "@/lib/payments";
import { recurringAmount } from "@/lib/series-form";
import type { RecurringEntry, RecurringPayment } from "@/types";

const dues: RecurringPayment = {
  id: "r1", team_id: null, user_id: "u1", name: "Dues", currency: "TRY", day_of_month: 1,
  start_month: "2026-09-01", end_month: null, created_at: "",
  amount_changes: [{ from: "2026-09-01", amount: 1000 }, { from: "2027-01-01", amount: 1200 }],
};
const entry = (over: Partial<RecurringEntry>): RecurringEntry => ({
  id: "e1", recurring_id: "r1", period: "2026-12-01", amount: null, is_paid: false, paid_at: null, due_date: null, created_at: "", ...over,
});
const month = (r: RecurringPayment, m = 11) => recurringOccurrenceForMonth(r, 2026, m)!;

describe("the monthly amount of a series", () => {
  it("holds until the next change, and earlier months keep theirs", () => {
    const amounts = getOccurrencesInRange([], [dues], new Date(2026, 10, 1), new Date(2027, 1, 28)).map((o) => o.amount);
    expect(amounts).toEqual([1000, 1000, 1200, 1200]);
  });

  it("is absent before its first change, after it was cleared and without any", () => {
    const changes = [{ from: "2027-01-01", amount: null }, { from: "2026-11-01", amount: 5 }];
    const r = { ...dues, amount_changes: changes };
    expect([9, 10, 11, 12].map((m) => effectiveAmountForMonth(r, m > 11 ? 2027 : 2026, m % 12))).toEqual([null, 5, 5, null]);
    expect(month({ ...dues, amount_changes: null })).not.toHaveProperty("seriesAmount");
    expect(month({ ...dues, amount_changes: undefined }).amount).toBeNull();
  });

  it("gives way to a month's own amount, and stays when that month is only ticked", () => {
    expect(month({ ...dues, entries: [entry({ amount: 900 })] })).toMatchObject({ amount: 900, amountFromSeries: false });
    expect(month({ ...dues, entries: [entry({ is_paid: true })] })).toMatchObject({ amount: 1000, amountFromSeries: true, isPaid: true });
    const twoLines = entry({ amounts: [{ currency: "USD", amount: 5 }, { currency: "TRY", amount: 7 }] });
    const lines = getOccurrencesInRange([], [{ ...dues, entries: [twoLines] }], new Date(2026, 11, 1), new Date(2026, 11, 31));
    expect(lines.map((o) => [o.currency, o.amount])).toEqual([["USD", 5], ["TRY", 7]]);
  });

  it("is the first one for a series that has not started", () => {
    expect(recurringAmount(dues, new Date(2026, 5, 1))).toBe(1000);
    expect(recurringAmount(dues, new Date(2027, 5, 1))).toBe(1200);
  });

  it("replaces the changes from its month on", () => {
    expect(setAmountFrom(dues.amount_changes, "2026-12-01", 1100)).toEqual([{ from: "2026-09-01", amount: 1000 }, { from: "2026-12-01", amount: 1100 }]);
    expect(setAmountFrom(dues.amount_changes, "2027-01-01", null)).toEqual([{ from: "2026-09-01", amount: 1000 }, { from: "2027-01-01", amount: null }]);
    expect(setAmountFrom(dues.amount_changes, "2026-09-01", null)).toEqual([]);
  });

  it("is read from a request only as a positive number or null", () => {
    expect([undefined, null, 12.5].map(readMonthlyAmount)).toEqual([undefined, null, 12.5]);
    expect([0, -1, NaN, Infinity, "5", ""].map(readMonthlyAmount)).toEqual(Array(6).fill(false));
  });
});

describe("editing a month of a series with a monthly amount", () => {
  const DAY = "2026-12-01";
  const quick = (text: string, date = DAY, r = dues) =>
    quickEditAmounts({ occurrence: month(r), text, initialText: String(month(r).amount), moved: date !== DAY });
  const save = (text: string, scope: "one" | "forward", date = DAY, r = dues) =>
    decideEditSubmit({ occurrence: month(r), reset: false, scope, date, initialDate: DAY, amounts: quick(text, date, r)! });

  it("asks about the following months for a new amount or day, not for another month", () => {
    const asks = (text: string, date = DAY, r = dues) => canApplyForward(month(r), date, DAY, quick(text, date, r));
    expect(asks("1200")).toBe(true);
    expect(asks("1000")).toBe(false);
    expect(asks("")).toBe(false);
    expect(asks("1000", "2026-12-05")).toBe(true);
    expect(asks("1200", "2027-01-05")).toBe(false);
  });

  it("never asks for a bill that is typed in every month, and keeps its amount to that month", () => {
    const card = { ...dues, amount_changes: null };
    expect(canApplyForward(month(card), DAY, DAY, [{ currency: "TRY", amount: 5 }])).toBe(false);
    expect(save("5", "forward", "2026-12-05", card).body).toEqual({ period: DAY, day: 5, amounts: [{ currency: "TRY", amount: 5 }] });
  });

  it("does not offer an amount the series cannot hold", () => {
    expect(canApplyForward(month(dues), DAY, DAY, [{ currency: "USD", amount: 5 }])).toBe(false);
    expect(canApplyForward(month(dues), DAY, DAY, [{ currency: "TRY", amount: 5 }, { currency: "USD", amount: 5 }])).toBe(false);
  });

  it("sends a raise for this month only or from this month on, with the day when that moved too", () => {
    expect(save("1200", "one")).toEqual({ url: "/api/recurring/r1/entry", body: { period: DAY, amounts: [{ currency: "TRY", amount: 1200 }] } });
    expect(save("1200", "forward")).toEqual({ url: "/api/recurring/r1/day-forward", body: { period: DAY, amount: 1200 } });
    expect(save("1200", "forward", "2026-12-05").body).toEqual({ period: DAY, day: 5, amount: 1200 });
  });

  it("does not pin the monthly amount to a month whose date alone is changed", () => {
    expect(save("1000", "one", "2026-12-05").body).toEqual({ period: DAY, due_date: "2026-12-05", amounts: [] });
    const lines = initialAmountLines(month(dues), [], [dues]);
    expect(lines).toEqual([{ currency: "TRY", amount: "1000" }]);
    expect(formAmounts({ occurrence: month(dues), lines, initialLines: lines })).toEqual([]);
  });
});
