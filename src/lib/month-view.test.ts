import { describe, it, expect } from "vitest";
import { countPayments, daysUntil, dueStatus, filterByTeam, groupByUrgency, paidSummaryText, summarizePaid } from "./month-view";
import type { Occurrence } from "@/types";

const today = new Date(2026, 11, 22, 15, 30);

const occ = (day: number, over: Partial<Occurrence> = {}): Occurrence => ({
  kind: "recurring",
  sourceId: `s${day}`,
  name: `Payment ${day}`,
  currency: "TRY",
  user_id: "u1",
  team_id: null,
  dueDate: new Date(2026, 11, day),
  amount: 100,
  isPaid: false,
  period: "2026-12-01",
  ...over,
});

describe("daysUntil", () => {
  it("counts calendar days, whatever the time of day is", () => {
    expect(daysUntil(new Date(2026, 11, 22), today)).toBe(0);
    expect(daysUntil(new Date(2026, 11, 23), today)).toBe(1);
    expect(daysUntil(new Date(2026, 11, 15), today)).toBe(-7);
  });
});

describe("dueStatus", () => {
  it("names today, tomorrow and how late a payment is", () => {
    expect(dueStatus(occ(22), today)).toEqual({ kind: "today" });
    expect(dueStatus(occ(23), today)).toEqual({ kind: "tomorrow" });
    expect(dueStatus(occ(15), today)).toEqual({ kind: "late", days: 7 });
    expect(dueStatus(occ(24), today)).toEqual({ kind: "date" });
  });

  it("shows a paid payment by its date, even an old one", () => {
    expect(dueStatus(occ(15, { isPaid: true }), today)).toEqual({ kind: "date" });
  });
});

describe("groupByUrgency", () => {
  const days = (items: Occurrence[]) => items.map((o) => o.dueDate.getDate());

  it("splits the current month into late, the next five days and the rest, with paid apart", () => {
    const { groups, paid } = groupByUrgency([occ(1, { isPaid: true }), occ(21), occ(22), occ(27), occ(28)], 2026, 11, today);
    expect(groups.map((g) => [g.id, days(g.items)])).toEqual([
      ["late", [21]],
      ["week", [22, 27]],
      ["later", [28]],
    ]);
    expect(days(paid)).toEqual([1]);
  });

  it("leaves out a group with nothing in it", () => {
    expect(groupByUrgency([occ(28)], 2026, 11, today).groups.map((g) => g.id)).toEqual(["later"]);
    expect(groupByUrgency([], 2026, 11, today).groups).toEqual([]);
  });

  it("keeps a past or future month in one group, over a year end", () => {
    expect(groupByUrgency([occ(1)], 2026, 10, today).groups.map((g) => g.id)).toEqual(["unpaid"]);
    expect(groupByUrgency([occ(1)], 2027, 0, today).groups.map((g) => g.id)).toEqual(["due"]);
  });
});

describe("countPayments", () => {
  it("counts a payment made in two currencies once, and every month of a series", () => {
    const usd = { currency: "USD", amount: 5 };
    expect(countPayments([occ(1), occ(1, usd), occ(2)])).toBe(2);
    expect(countPayments([occ(1), occ(1, { period: "2027-01-01" })])).toBe(2);
    const loan = occ(3, { kind: "installment", period: undefined, installmentIndex: 0 });
    expect(countPayments([loan, { ...loan, ...usd }, { ...loan, installmentIndex: 1 }])).toBe(2);
    expect(countPayments([])).toBe(0);
  });
});

describe("summarizePaid", () => {
  it("reports lira as the headline and the rest beside it, without converting", () => {
    const summary = summarizePaid([
      occ(1, { isPaid: true, amount: 300 }),
      occ(22, { amount: 100 }),
      occ(24, { amount: null }),
      occ(25, { currency: "USD", amount: 9.99 }),
      occ(26, { currency: "USD", amount: 5, isPaid: true }),
    ]);
    expect(summary).toEqual({ currency: "TRY", left: 100, paid: 300, due: 400, ratio: 0.5, otherLeft: { USD: 9.99 }, otherPaid: { USD: 5 }, otherDue: { USD: 14.99 }, missing: 1 });
  });

  it("fills the bar by the sum in one currency, and by the count of payments in several", () => {
    const lira = [occ(1, { isPaid: true, amount: 300 }), occ(2, { amount: 100 })];
    expect(summarizePaid(lira).ratio).toBe(0.75);
    const dollars = occ(3, { currency: "USD", amount: 5000 });
    expect(summarizePaid([lira[0], dollars]).ratio).toBe(0.5);
    expect(summarizePaid([lira[0], { ...dollars, isPaid: true }]).ratio).toBe(1);
  });

  it("counts a payment made in two currencies once", () => {
    const both = [occ(1, { isPaid: true }), occ(1, { isPaid: true, currency: "USD", amount: 5 })];
    expect(summarizePaid([...both, occ(2)]).ratio).toBe(0.5);
  });

  it("uses the other currency when there is no lira", () => {
    const summary = summarizePaid([occ(1, { currency: "EUR", amount: 40 })]);
    expect(summary).toMatchObject({ currency: "EUR", left: 40, due: 40, ratio: 0, otherLeft: {} });
  });

  it("is zero, not NaN, for an empty month", () => {
    expect(summarizePaid([])).toEqual({ currency: "TRY", left: 0, paid: 0, due: 0, ratio: 0, otherLeft: {}, otherPaid: {}, otherDue: {}, missing: 0 });
  });
});

describe("paidSummaryText", () => {
  it("keeps the other currencies apart from what is left, and joined to the paid and total sums", () => {
    const summary = summarizePaid([occ(1, { isPaid: true }), occ(2), occ(3, { currency: "USD", amount: 5 })]);
    expect(paidSummaryText(summary, "tr-TR")).toEqual({ left: "₺100,00", otherLeft: "$5,00", paid: "₺100,00", due: "₺200,00 + $5,00" });
  });
});

describe("filterByTeam", () => {
  const items = [occ(1), occ(2, { team_id: "t1" }), occ(3, { team_id: "t2" })];

  it("keeps all, the personal ones, or one team's", () => {
    expect(filterByTeam(items, "all")).toHaveLength(3);
    expect(filterByTeam(items, "personal")).toEqual([items[0]]);
    expect(filterByTeam(items, "t2")).toEqual([items[2]]);
  });
});
