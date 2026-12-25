import { describe, expect, it } from "vitest";
import { formAmounts, initialAmountLines, quickEditAmounts } from "@/lib/amount-lines";
import { amountGoesForward, canApplyForward, decideEditSubmit } from "@/lib/edit-occurrence";
import { readMonth, readMonthlyAmount } from "@/lib/monthly-amount";
import { effectiveAmountForMonth, getOccurrencesInRange, recurringOccurrenceForMonth, setAmountFrom } from "@/lib/payments";
import { recurringAmount, recurringSeriesState } from "@/lib/series-form";
import type { RecurringEntry, RecurringPayment } from "@/types";

const dues: RecurringPayment = {
  id: "r1", team_id: null, user_id: "u1", name: "Dues", currency: "TRY", day_of_month: 1,
  start_month: "2026-09-01", end_month: null, created_at: "",
  amount_changes: [{ from: "2026-09-01", amount: 1000, currency: "TRY" }, { from: "2027-01-01", amount: 1200, currency: "TRY" }],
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
    const changes = [{ from: "2027-01-01", amount: null, currency: "TRY" }, { from: "2026-11-01", amount: 5, currency: "TRY" }];
    const r = { ...dues, amount_changes: changes };
    expect([9, 10, 11, 12].map((m) => effectiveAmountForMonth(r, m > 11 ? 2027 : 2026, m % 12))).toEqual([null, { currency: "TRY", amount: 5 }, { currency: "TRY", amount: 5 }, null]);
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

  it("stays out of a month that was paid without an amount, until one is typed there", () => {
    const blank = { ...dues, entries: [entry({ is_paid: true, amounts: [] })] };
    expect(month(blank)).toMatchObject({ amount: null, currency: "TRY", amountFromSeries: false, isPaid: true });
    expect(getOccurrencesInRange([], [blank], new Date(2026, 11, 1), new Date(2026, 11, 31)).map((o) => o.amount)).toEqual([null]);
    expect(initialAmountLines(month(blank), [], [blank])).toEqual([{ currency: "TRY", amount: "" }]);
    expect(quickEditAmounts({ occurrence: month(blank), text: "900", initialText: "", moved: false })).toEqual([{ currency: "TRY", amount: 900 }]);
    // Moving its date, in either form, says nothing about the amount: an empty list would end the mark.
    const initialLines = initialAmountLines(month(blank), [], [blank]);
    const untouched = [
      quickEditAmounts({ occurrence: month(blank), text: "", initialText: "", moved: true }),
      formAmounts({ occurrence: month(blank), lines: initialLines, initialLines }),
    ];
    for (const amounts of untouched) {
      const move = (scope: "one" | "forward") =>
        decideEditSubmit({ occurrence: month(blank), reset: false, scope, date: "2026-12-05", initialDate: "2026-12-01", amounts: amounts! }).body;
      expect(move("one")).toEqual({ period: "2026-12-01", due_date: "2026-12-05" });
      expect(move("forward")).toEqual({ period: "2026-12-01", day: 5 });
    }
  });

  it("gives way to a kept amount only while the month is paid", () => {
    const kept = (is_paid: boolean) => ({ ...dues, entries: [entry({ is_paid, amounts: [{ currency: "TRY", amount: 800, kept: true }] })] });
    const shown = (r: RecurringPayment) => getOccurrencesInRange([], [r], new Date(2026, 11, 1), new Date(2026, 11, 31)).map((o) => o.amount);
    expect(month(kept(true))).toMatchObject({ amount: 800, amountFromSeries: false, amountKept: true });
    expect(shown(kept(true))).toEqual([800]);
    expect(month(kept(false))).toMatchObject({ amount: 1000, amountFromSeries: true });
    expect(month(kept(false))).not.toHaveProperty("amountKept");
    expect(shown(kept(false))).toEqual([1000]);
    expect(initialAmountLines(month(kept(false)), [], [kept(false)])).toEqual([{ currency: "TRY", amount: "1000" }]);
    expect(month({ ...dues, entries: [entry({ amounts: [{ currency: "TRY", amount: 800 }] })] })).toMatchObject({ amount: 800 });
  });

  it("comes back to a month that is marked unpaid again", () => {
    expect(month({ ...dues, entries: [entry({ is_paid: false, amounts: [] })] })).toMatchObject({ amount: 1000, amountFromSeries: true, isPaid: false });
  });

  it("gives a month paid without an amount the currency of that month, not of the series now", () => {
    const moved = { ...dues, currency: "USD", entries: [entry({ is_paid: true, amounts: [] })] };
    expect(month(moved)).toMatchObject({ amount: null, currency: "TRY" });
    expect(initialAmountLines(month(moved), [], [moved])).toEqual([{ currency: "TRY", amount: "" }]);
    expect(month({ ...moved, entries: [entry({ amount: 900 })] }).currency).toBe("USD");
  });

  it("is the first one for a series that has not started", () => {
    expect(recurringAmount(dues, new Date(2026, 5, 1))?.amount).toBe(1000);
    expect(recurringAmount(dues, new Date(2027, 5, 1))?.amount).toBe(1200);
  });

  it("replaces the changes from its month on", () => {
    expect(setAmountFrom(dues.amount_changes, { from: "2026-12-01", amount: 1100, currency: "TRY" })).toEqual([{ from: "2026-09-01", amount: 1000, currency: "TRY" }, { from: "2026-12-01", amount: 1100, currency: "TRY" }]);
    expect(setAmountFrom(dues.amount_changes, { from: "2027-01-01", amount: null, currency: "TRY" })).toEqual([{ from: "2026-09-01", amount: 1000, currency: "TRY" }, { from: "2027-01-01", amount: null, currency: "TRY" }]);
    expect(setAmountFrom(dues.amount_changes, { from: "2026-09-01", amount: null, currency: "TRY" })).toEqual([]);
  });

  it("keeps its currency when the series moves to another one", () => {
    const moved = { ...dues, currency: "USD", amount_changes: [dues.amount_changes![0], { from: "2027-01-01", amount: 30, currency: "USD" }] };
    const months = getOccurrencesInRange([], [moved], new Date(2026, 11, 1), new Date(2027, 0, 31));
    expect(months.map((o) => [o.currency, o.amount])).toEqual([["TRY", 1000], ["USD", 30]]);
    expect(initialAmountLines(months[0], [], [moved])).toEqual([{ currency: "TRY", amount: "1000" }]);
  });

  it("starts a new amount after the months already paid", () => {
    const paid = { ...dues, entries: [entry({ is_paid: true })] };
    expect(recurringSeriesState(paid, "2026-12-01")).toMatchObject({ amountFrom: "2027-01-01", amount: "1200" });
    // The list still names what this month costs.
    expect(recurringAmount(paid, new Date(2026, 11, 20))?.amount).toBe(1000);
    expect(recurringSeriesState(dues, "2026-12-01")).toMatchObject({ amountFrom: "2026-12-01", amount: "1000" });
  });

  it("reads a month from a request, and nothing that is not one", () => {
    expect(["2026-12", "2026-12-01", "2026-13", "2026-00-01", undefined, "x"].map(readMonth)).toEqual(["2026-12-01", "2026-12-01", null, null, null, null]);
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

  it("offers the series' currency to a month that had the same number in another one", () => {
    const foreign = month({ ...dues, entries: [entry({ amounts: [{ currency: "USD", amount: 1200 }] })] });
    expect(canApplyForward(foreign, DAY, DAY, [{ currency: "TRY", amount: 1200 }])).toBe(true);
    expect(canApplyForward(foreign, DAY, DAY, [{ currency: "USD", amount: 1200 }])).toBe(false);
  });

  it("takes the same amount typed another way as left alone, and refuses a cleared one", () => {
    expect(quick("1.000,00")).toEqual([]);
    const initialLines = initialAmountLines(month(dues), [], [dues]);
    const typed = (amount: string) => formAmounts({ occurrence: month(dues), lines: [{ currency: "TRY", amount }], initialLines });
    expect(typed("1.000")).toEqual([]);
    expect(typed("")).toBeNull();
  });

  it("clears a month's own amount to go back to the monthly one", () => {
    const own = { ...dues, entries: [entry({ amount: 900 })] };
    const initialLines = initialAmountLines(month(own), [], [own]);
    expect(formAmounts({ occurrence: month(own), lines: [{ currency: "TRY", amount: "" }], initialLines })).toEqual([]);
  });

  it("makes a month follow the series again when its own amount is set back to the monthly one", () => {
    const own = { ...dues, entries: [entry({ amount: 900 })] };
    expect(quick("1.000", DAY, own)).toEqual([]);
    const initialLines = initialAmountLines(month(own), [], [own]);
    expect(formAmounts({ occurrence: month(own), lines: [{ currency: "TRY", amount: "1000" }], initialLines })).toEqual([]);
    expect(formAmounts({ occurrence: month(own), lines: [{ currency: "USD", amount: "1000" }], initialLines })).toEqual([{ currency: "USD", amount: 1000 }]);
  });

  it("stores the monthly amount itself when it is typed into a month paid without one", () => {
    const blank = { ...dues, entries: [entry({ is_paid: true, amounts: [] })] };
    const own = [{ currency: "TRY", amount: 1000 }];
    expect(quick("1000", DAY, blank)).toEqual(own);
    const initialLines = initialAmountLines(month(blank), [], [blank]);
    expect(formAmounts({ occurrence: month(blank), lines: [{ currency: "TRY", amount: "1000" }], initialLines })).toEqual(own);
    expect(save("1000", "one", DAY, blank).body).toEqual({ period: DAY, amounts: own });
    expect(save("1000", "forward", "2026-12-05", blank).body).toEqual({ period: DAY, day: 5, amounts: own });
    // The later months have it already, so there is nothing to ask.
    expect(canApplyForward(month(blank), DAY, DAY, own)).toBe(false);
    expect(canApplyForward(month(blank), DAY, DAY, [{ currency: "TRY", amount: 1200 }])).toBe(true);
  });

  it("does not turn a kept amount into a typed one when only the date is changed", () => {
    const kept = { ...dues, entries: [entry({ is_paid: true, amounts: [{ currency: "TRY", amount: 800, kept: true }] })] };
    expect(save("800", "one", "2026-12-05", kept).body).toEqual({ period: DAY, due_date: "2026-12-05" });
    expect(save("800", "forward", "2026-12-05", kept).body).toEqual({ period: DAY, day: 5 });
    const initialLines = initialAmountLines(month(kept), [], [kept]);
    // Cleared, the paid month would show the new amount without a word.
    expect(formAmounts({ occurrence: month(kept), lines: [{ currency: "TRY", amount: "" }], initialLines })).toBeNull();
    expect(save("850", "one", DAY, kept).body).toEqual({ period: DAY, amounts: [{ currency: "TRY", amount: 850 }] });
  });

  it("still sends the empty list that drops a month's own amount", () => {
    const own = { ...dues, entries: [entry({ amount: 900 })] };
    expect(decideEditSubmit({ occurrence: month(own), reset: false, scope: "one", date: DAY, initialDate: DAY, amounts: [] }).body).toEqual({ period: DAY, amounts: [] });
  });

  it("says whether the amount goes along with a moved day", () => {
    expect(amountGoesForward(month(dues), quick("1200", "2026-12-05"))).toBe(true);
    expect(amountGoesForward(month(dues), quick("1000", "2026-12-05"))).toBe(false);
    expect(amountGoesForward(month({ ...dues, amount_changes: null }), [{ currency: "TRY", amount: 5 }])).toBe(false);
  });

  it("sends a raise for this month only or from this month on, with the day when that moved too", () => {
    expect(save("1200", "one")).toEqual({ url: "/api/recurring/r1/entry", body: { period: DAY, amounts: [{ currency: "TRY", amount: 1200 }] } });
    expect(save("1200", "forward")).toEqual({ url: "/api/recurring/r1/day-forward", body: { period: DAY, amount: 1200, amount_currency: "TRY" } });
    expect(save("1200", "forward", "2026-12-05").body).toEqual({ period: DAY, day: 5, amount: 1200, amount_currency: "TRY" });
  });

  it("keeps a month's own amount to that month when only its day moves forward", () => {
    const own = { ...dues, entries: [entry({ amount: 900 })] };
    expect(save("900", "forward", "2026-12-05", own)).toEqual({
      url: "/api/recurring/r1/day-forward",
      body: { period: DAY, day: 5, amounts: [{ currency: "TRY", amount: 900 }] },
    });
  });

  it("does not ask about the following months when a month's own amount and day are left alone", () => {
    const own = { ...dues, entries: [entry({ amount: 900 })] };
    expect(canApplyForward(month(own), DAY, DAY, [{ currency: "TRY", amount: 900 }])).toBe(false);
  });

  it("does not pin the monthly amount to a month whose date alone is changed", () => {
    expect(save("1000", "one", "2026-12-05").body).toEqual({ period: DAY, due_date: "2026-12-05" });
    const lines = initialAmountLines(month(dues), [], [dues]);
    expect(lines).toEqual([{ currency: "TRY", amount: "1000" }]);
    expect(formAmounts({ occurrence: month(dues), lines, initialLines: lines })).toEqual([]);
  });
});
