import { describe, it, expect } from "vitest";
import {
  markPaidRequest,
  occurrenceKey,
  savingKey,
  groupOccurrencesByDay,
  groupOccurrencesByMonth,
  occurrenceTypeBadge,
} from "./occurrences";
import type { Occurrence } from "@ptracker/shared/types";

function occ(over: Partial<Occurrence>): Occurrence {
  return {
    kind: "installment", sourceId: "p1", name: "Laptop", currency: "TRY",
    user_id: "u1", team_id: null, dueDate: new Date(2026, 6, 10), amount: 100,
    isPaid: false, installmentIndex: 2, totalInstallments: 12, ...over,
  };
}

describe("markPaidRequest", () => {
  it("marks an unpaid installment paid by advancing paid_installments to index+1", () => {
    const r = markPaidRequest(occ({ kind: "installment", installmentIndex: 2, isPaid: false }));
    expect(r).toEqual({ url: "/api/payments/p1", method: "PATCH", body: { paid_installments: 3 } });
  });
  it("unmarks a paid installment by setting paid_installments back to its index", () => {
    const r = markPaidRequest(occ({ kind: "installment", installmentIndex: 2, isPaid: true }));
    expect(r.body).toEqual({ paid_installments: 2 });
  });
  it("toggles a recurring entry via PUT with the period", () => {
    const r = markPaidRequest(occ({ kind: "recurring", sourceId: "r1", period: "2026-07-01", isPaid: false, installmentIndex: undefined }));
    expect(r).toEqual({ url: "/api/recurring/r1/entry", method: "PUT", body: { period: "2026-07-01", is_paid: true } });
  });
});

describe("occurrenceKey", () => {
  it("is unique across installment lines and currencies", () => {
    const a = occurrenceKey(occ({ installmentIndex: 0, currency: "TRY" }));
    const b = occurrenceKey(occ({ installmentIndex: 0, currency: "USD" }));
    const c = occurrenceKey(occ({ installmentIndex: 1, currency: "TRY" }));
    expect(new Set([a, b, c]).size).toBe(3);
  });
});

describe("savingKey", () => {
  it("is one for a whole instalment plan, whose ticks change the same count", () => {
    expect(savingKey(occ({ installmentIndex: 3 }))).toBe(savingKey(occ({ installmentIndex: 4, currency: "USD" })));
    expect(savingKey(occ({}))).not.toBe(savingKey(occ({ sourceId: "p2" })));
  });

  it("is one per month for a reminder", () => {
    const month = (period: string) => savingKey(occ({ kind: "recurring", installmentIndex: undefined, period }));
    expect(month("2026-07-01")).not.toBe(month("2026-08-01"));
  });
});

describe("occurrenceTypeBadge", () => {
  it("returns the caller's monthly label for recurring, in whatever language", () => {
    const recurring = occ({ kind: "recurring", installmentIndex: undefined });
    expect(occurrenceTypeBadge(recurring, "Aylık")).toBe("Aylık");
    expect(occurrenceTypeBadge(recurring, "Monthly")).toBe("Monthly");
  });
  it("shows 1-indexed N/M for installments, ignoring the label", () => {
    expect(occurrenceTypeBadge(occ({ kind: "installment", installmentIndex: 2, totalInstallments: 12 }), "Aylık")).toBe("3/12");
    expect(occurrenceTypeBadge(occ({ kind: "installment", installmentIndex: 0, totalInstallments: 6 }), "Aylık")).toBe("1/6");
  });
});

describe("groupOccurrencesByDay", () => {
  it("groups by calendar day and sorts ascending", () => {
    const groups = groupOccurrencesByDay([
      occ({ dueDate: new Date(2026, 6, 20), name: "B" }),
      occ({ dueDate: new Date(2026, 6, 5), name: "A" }),
      occ({ dueDate: new Date(2026, 6, 5), name: "A2" }),
    ]);
    expect(groups.map((g) => g.date.getDate())).toEqual([5, 20]);
    expect(groups[0].items.map((o) => o.name)).toEqual(["A", "A2"]);
  });
});

describe("groupOccurrencesByMonth", () => {
  it("splits a date-ascending list at the year-crossing month boundary", () => {
    const a = occ({ sourceId: "a", dueDate: new Date(2026, 11, 5) });
    const b = occ({ sourceId: "b", dueDate: new Date(2027, 0, 3) });
    expect(groupOccurrencesByMonth([a, b])).toEqual([
      { key: "2026-11", year: 2026, month: 11, items: [a] },
      { key: "2027-0", year: 2027, month: 0, items: [b] },
    ]);
  });
  it("keeps same-month items in one group in input order", () => {
    const a = occ({ sourceId: "a", dueDate: new Date(2026, 11, 5) });
    const b = occ({ sourceId: "b", dueDate: new Date(2026, 11, 20) });
    const c = occ({ sourceId: "c", dueDate: new Date(2027, 0, 3) });
    const groups = groupOccurrencesByMonth([a, b, c]);
    expect(groups).toHaveLength(2);
    expect(groups[0].items).toEqual([a, b]);
    expect(groups[1].items).toEqual([c]);
  });
  it("returns no groups for an empty list", () => {
    expect(groupOccurrencesByMonth([])).toEqual([]);
  });
});
