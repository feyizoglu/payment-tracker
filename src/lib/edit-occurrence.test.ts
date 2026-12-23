import { describe, it, expect } from "vitest";
import { decideEditSubmit } from "@/lib/edit-occurrence";
import { Occurrence, Payment } from "@/types";

function recurringOcc(over: Partial<Occurrence> = {}): Occurrence {
  return {
    kind: "recurring", sourceId: "r1", name: "X", currency: "TRY",
    user_id: "u1", team_id: null, dueDate: new Date(2026, 6, 15),
    amount: null, isPaid: false, period: "2026-07-01", ...over,
  };
}

function installmentOcc(over: Partial<Occurrence> = {}): Occurrence {
  return {
    kind: "installment", sourceId: "p1", name: "X", currency: "TRY",
    user_id: "u1", team_id: null, dueDate: new Date(2026, 6, 10),
    amount: 100, isPaid: false, installmentIndex: 2, totalInstallments: 12, ...over,
  };
}

describe("decideEditSubmit", () => {
  const amounts = [{ currency: "TRY", amount: 500 }];

  it("recurring + scope one + same-month day change -> entry override", () => {
    const { url, body } = decideEditSubmit({
      occurrence: recurringOcc(), reset: false, scope: "one",
      date: "2026-07-20", initialDate: "2026-07-15", amounts,
    });
    expect(url).toBe("/api/recurring/r1/entry");
    expect(body).toEqual({ period: "2026-07-01", due_date: "2026-07-20", amounts });
  });

  it("recurring + scope forward + same-month day change -> day-forward with the day", () => {
    const { url, body } = decideEditSubmit({
      occurrence: recurringOcc(), reset: false, scope: "forward",
      date: "2026-07-20", initialDate: "2026-07-15", amounts,
    });
    expect(url).toBe("/api/recurring/r1/day-forward");
    expect(body).toEqual({ period: "2026-07-01", day: 20, amounts });
  });

  it("suppresses forward when the date moves to another month", () => {
    const { url, body } = decideEditSubmit({
      occurrence: recurringOcc(), reset: false, scope: "forward",
      date: "2026-08-03", initialDate: "2026-07-15", amounts,
    });
    expect(url).toBe("/api/recurring/r1/entry");
    expect(body).toEqual({ period: "2026-07-01", due_date: "2026-08-03", amounts });
  });

  it("installment + scope forward -> day-forward with from_installment_index + day", () => {
    const { url, body } = decideEditSubmit({
      occurrence: installmentOcc(), reset: false, scope: "forward",
      date: "2026-07-05", initialDate: "2026-07-10", amounts,
    });
    expect(url).toBe("/api/payments/p1/day-forward");
    expect(body).toEqual({ from_installment_index: 2, day: 5, amounts });
  });

  it("installment + scope one -> override with due_date", () => {
    const { url, body } = decideEditSubmit({
      occurrence: installmentOcc(), reset: false, scope: "one",
      date: "2026-07-05", initialDate: "2026-07-10", amounts,
    });
    expect(url).toBe("/api/payments/p1/override");
    expect(body).toEqual({ installment_index: 2, due_date: "2026-07-05", amounts });
  });

  it("leaves a reminder's date out when only the amount changes, so the month follows the series", () => {
    const { url, body } = decideEditSubmit({
      occurrence: recurringOcc(), reset: false, scope: "one",
      date: "2026-07-15", initialDate: "2026-07-15", amounts,
    });
    expect(url).toBe("/api/recurring/r1/entry");
    expect(body).toEqual({ period: "2026-07-01", amounts });
  });

  it("keeps an installment on the plan's day, or on its own stored day, when only the amount changes", () => {
    const plan: Payment = {
      id: "p1", team_id: null, user_id: "u1", name: "X", amount: 1200, currency: "TRY", start_date: "2026-05-10",
      day_of_month: 10, total_installments: 12, paid_installments: 0, created_at: "",
    };
    const moved: Payment = {
      ...plan,
      overrides: [{ id: "o1", payment_id: "p1", installment_index: 2, due_date: "2026-07-18", amount: null, created_at: "" }],
    };
    const save = (payment: Payment | undefined, date: string) =>
      decideEditSubmit({ occurrence: installmentOcc(), payment, reset: false, scope: "one", date, initialDate: date, amounts }).body;
    expect(save(plan, "2026-07-10")).toEqual({ installment_index: 2, due_date: null, amounts });
    expect(save(moved, "2026-07-18")).toEqual({ installment_index: 2, due_date: "2026-07-18", amounts });
    // Without the plan it cannot tell whether the date is a stored one, so it does not drop it.
    expect(save(undefined, "2026-07-18")).toEqual({ installment_index: 2, due_date: "2026-07-18", amounts });
  });

  it("reset suppresses forward and clears the recurring date override", () => {
    const { url, body } = decideEditSubmit({
      occurrence: recurringOcc(), reset: true, scope: "forward",
      date: "2026-07-20", initialDate: "2026-07-15", amounts,
    });
    expect(url).toBe("/api/recurring/r1/entry");
    expect(body).toEqual({ period: "2026-07-01", due_date: null });
  });

  it("reset on an installment removes the override (due_date + amount null)", () => {
    const { url, body } = decideEditSubmit({
      occurrence: installmentOcc(), reset: true, scope: "one",
      date: "2026-07-10", initialDate: "2026-07-10", amounts,
    });
    expect(url).toBe("/api/payments/p1/override");
    expect(body).toEqual({ installment_index: 2, due_date: null, amount: null });
  });

  it("an empty date is not a pure day change -> per-occurrence entry with null date", () => {
    const { url, body } = decideEditSubmit({
      occurrence: recurringOcc(), reset: false, scope: "forward",
      date: "", initialDate: "2026-07-15", amounts,
    });
    expect(url).toBe("/api/recurring/r1/entry");
    expect(body).toEqual({ period: "2026-07-01", due_date: null, amounts });
  });
});
