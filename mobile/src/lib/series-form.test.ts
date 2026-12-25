import { describe, it, expect, vi } from "vitest";
import type { Payment, RecurringPayment } from "@ptracker/shared/types";
import {
  installmentSeriesState,
  recurringSeriesState,
  validateInstallmentSeries,
  validateRecurringSeries,
  installmentSeriesToBody,
  recurringSeriesToBody,
} from "@/lib/series-form";

const messages = {
  fillRequired: "fill-required",
  amountPositive: "amount-positive",
  installmentsRange: "installments-range",
  installmentsBelowPaid: "installments-below-paid",
  dayRange: "day-range",
  amountAfterEnd: "amount-after-end",
};

const payment: Payment = {
  id: "p1",
  team_id: null,
  user_id: "u1",
  name: "Laptop",
  amount: 1200,
  currency: "USD",
  start_date: "2026-01-10",
  day_of_month: 10,
  total_installments: 12,
  paid_installments: 3,
  created_at: "",
};

const recurring: RecurringPayment = {
  id: "r1",
  team_id: null,
  user_id: "u1",
  name: "Rent",
  currency: "TRY",
  day_of_month: 5,
  start_month: "2026-01-01",
  end_month: "2026-12-01",
  created_at: "",
};

describe("initial state", () => {
  it("reads an installment payment", () => {
    expect(installmentSeriesState(payment)).toEqual({
      name: "Laptop",
      amount: "1200",
      currency: "USD",
      bank: "",
      shownBank: "",
      totalInstallments: "12",
    });
  });

  it("keeps a three-decimal total the same when it is saved unchanged", () => {
    for (const amount of [12.345, 999.999, 1200]) {
      expect(installmentSeriesToBody(installmentSeriesState({ ...payment, amount })).amount).toBe(amount);
    }
  });

  it("trims the stored end_month down to the picker's 'yyyy-MM'", () => {
    expect(recurringSeriesState(recurring).endMonth).toBe("2026-12");
    expect(recurringSeriesState({ ...recurring, end_month: null }).endMonth).toBe("");
  });
});

describe("validateInstallmentSeries", () => {
  const state = installmentSeriesState(payment);

  it("accepts unchanged values", () => {
    expect(validateInstallmentSeries(state, payment.paid_installments, messages)).toBeNull();
  });

  it("requires a name and a positive amount", () => {
    expect(validateInstallmentSeries({ ...state, name: " " }, 3, messages)).toBe("fill-required");
    expect(validateInstallmentSeries({ ...state, amount: "0" }, 3, messages)).toBe("amount-positive");
    expect(validateInstallmentSeries({ ...state, amount: "" }, 3, messages)).toBe("amount-positive");
  });

  it("bounds the installment count", () => {
    expect(validateInstallmentSeries({ ...state, totalInstallments: "0" }, 0, messages)).toBe(
      "installments-range"
    );
    expect(validateInstallmentSeries({ ...state, totalInstallments: "121" }, 0, messages)).toBe(
      "installments-range"
    );
  });

  it("refuses to shrink the series below the paid installments", () => {
    expect(validateInstallmentSeries({ ...state, totalInstallments: "2" }, 3, messages)).toBe(
      "installments-below-paid"
    );
    expect(validateInstallmentSeries({ ...state, totalInstallments: "3" }, 3, messages)).toBeNull();
  });
});

describe("validateRecurringSeries", () => {
  const state = recurringSeriesState(recurring);

  it("accepts unchanged values", () => {
    expect(validateRecurringSeries(state, messages)).toBeNull();
  });

  it("takes a blank monthly amount, but not one that is not positive", () => {
    expect(validateRecurringSeries({ ...state, amount: " " }, messages)).toBeNull();
    expect(validateRecurringSeries({ ...state, amount: "0" }, messages)).toBe("amount-positive");
    expect(validateRecurringSeries({ ...state, amount: "abc" }, messages)).toBe("amount-positive");
  });

  it("refuses a new amount that no month would show, unless the end is moved too", () => {
    const over = { ...state, amount: "5", amountFrom: "2027-01-01", endMonth: "2026-12" };
    expect(validateRecurringSeries(over, messages)).toBe("amount-after-end");
    expect(validateRecurringSeries({ ...over, endMonth: "2027-01" }, messages)).toBeNull();
    expect(validateRecurringSeries({ ...over, endMonth: "" }, messages)).toBeNull();
    expect(validateRecurringSeries({ ...over, amount: "" }, messages)).toBeNull();
    // Clearing the amount, or only another currency, is not a new amount.
    expect(validateRecurringSeries({ ...over, amount: "", shownAmount: "5" }, messages)).toBeNull();
    expect(validateRecurringSeries({ ...over, shownAmount: "5", currency: "USD" }, messages)).toBeNull();
  });

  it("bounds the day of month", () => {
    expect(validateRecurringSeries({ ...state, dayOfMonth: "0" }, messages)).toBe("day-range");
    expect(validateRecurringSeries({ ...state, dayOfMonth: "32" }, messages)).toBe("day-range");
    expect(validateRecurringSeries({ ...state, dayOfMonth: "" }, messages)).toBe("day-range");
    expect(validateRecurringSeries({ ...state, dayOfMonth: "31" }, messages)).toBeNull();
  });
});

describe("request bodies", () => {
  it("sends numbers, not the raw strings", () => {
    expect(installmentSeriesToBody({ ...installmentSeriesState(payment), name: " Laptop ", amount: "999.5", currency: "EUR", totalInstallments: "6" })).toEqual({
      name: "Laptop",
      amount: 999.5,
      currency: "EUR",
      total_installments: 6,
    });
  });

  it("reads a Turkish-formatted installment amount", () => {
    const edited = { ...installmentSeriesState(payment), amount: "12.480,50" };
    expect(validateInstallmentSeries(edited, payment.paid_installments, messages)).toBeNull();
    expect(installmentSeriesToBody(edited).amount).toBe(12480.5);
  });

  it("clears the end month with null so the server unsets it", () => {
    expect(recurringSeriesToBody({ ...recurringSeriesState(recurring), endMonth: "" }, recurring).end_month).toBeNull();
    expect(recurringSeriesToBody({ ...recurringSeriesState(recurring), endMonth: "2027-03" }, recurring).end_month).toBe(
      "2027-03"
    );
  });

  it("sends the bank only when it was changed, and null when it was taken away", () => {
    const loan = installmentSeriesState({ ...payment, bank: "teb" });
    const rent = recurringSeriesState({ ...recurring, bank: "teb" });
    expect(installmentSeriesToBody(loan)).not.toHaveProperty("bank");
    expect(recurringSeriesToBody(rent, recurring)).not.toHaveProperty("bank");
    expect(installmentSeriesToBody({ ...loan, bank: "qnb" }).bank).toBe("qnb");
    expect(installmentSeriesToBody({ ...loan, bank: "" }).bank).toBeNull();
    expect(recurringSeriesToBody({ ...rent, bank: "" }, recurring).bank).toBeNull();
  });

  it("sends the monthly amount only when it was changed, never from before the start, and null when it was cleared", () => {
    const dues = { ...recurring, start_month: "2030-01-01", amount_changes: [{ from: "2030-01-01", amount: 1000, currency: "TRY" }] };
    const state = recurringSeriesState(dues);
    expect(state.amount).toBe("1000");
    expect(recurringSeriesToBody(state, dues)).not.toHaveProperty("amount");
    expect(recurringSeriesToBody({ ...state, amount: "1.200,50" }, dues)).toMatchObject({ amount: 1200.5, amount_from: "2030-01-01" });
    expect(recurringSeriesToBody({ ...state, amount: "" }, dues).amount).toBeNull();
    expect(recurringSeriesToBody({ ...state, amount: "1.000,00" }, dues)).not.toHaveProperty("amount");
    // The new currency counts from the same month as an amount would.
    expect(recurringSeriesToBody({ ...state, currency: "USD" }, dues)).toMatchObject({ currency: "USD", amount: 1000, amount_currency: "USD", amount_from: "2030-01-01" });
    // Opened from a month in the earlier currency, saving something else leaves the series' currency.
    expect(recurringSeriesToBody({ ...state, name: "New" }, { ...dues, currency: "USD" }).currency).toBe("USD");
  });

  it("sends a changed currency of a series without a monthly amount, and no amount with it", () => {
    const body = recurringSeriesToBody({ ...recurringSeriesState(recurring), currency: "USD" }, recurring);
    expect(body.currency).toBe("USD");
    expect(body).not.toHaveProperty("amount");
  });

  it("opens on the currency of the month's amount, not the series' own, and sends a new amount in it", () => {
    const amount_changes = [{ from: "2026-01-01", amount: 1000, currency: "TRY" }, { from: "2026-12-01", amount: 30, currency: "USD" }];
    const moved = { ...recurring, currency: "USD", amount_changes };
    const november = recurringSeriesState(moved, "2026-11-01");
    expect(november).toMatchObject({ amount: "1000", currency: "TRY" });
    expect(recurringSeriesToBody({ ...november, amount: "1200" }, moved)).toMatchObject({ currency: "TRY", amount: 1200, amount_currency: "TRY", amount_from: "2026-11-01" });
    // Blank months take the series' currency, so it has to be the one that was shown.
    expect(recurringSeriesToBody({ ...november, amount: "" }, moved)).toMatchObject({ currency: "TRY", amount: null, amount_currency: "TRY" });
    expect(recurringSeriesToBody({ ...november, name: "New" }, moved).currency).toBe("USD");
  });

  it("keeps the earlier day changes unless the day itself is edited", () => {
    const moved = { ...recurring, day_of_month: 5, day_changes: [{ from: "2020-01-01", day: 10 }] };
    const state = recurringSeriesState(moved);
    expect(state.dayOfMonth).toBe("10");
    const renamed = recurringSeriesToBody({ ...state, name: "New" }, moved);
    expect(renamed).toMatchObject({ name: "New", day_of_month: 5 });
    expect(renamed).not.toHaveProperty("day_changes");
    expect(recurringSeriesToBody({ ...state, dayOfMonth: "15" }, moved)).toMatchObject({ day_of_month: 15, day_changes: [] });
  });

  it("shows the day of the month it was opened from, so a coming change can be taken back there", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date(2026, 11, 23));
      const moved = { ...recurring, day_of_month: 5, day_changes: [{ from: "2027-01-01", day: 10 }] };
      expect(recurringSeriesState(moved).dayOfMonth).toBe("5");
      const january = recurringSeriesState(moved, "2027-01-01");
      expect(january.dayOfMonth).toBe("10");
      expect(recurringSeriesToBody({ ...january, dayOfMonth: "5" }, moved)).toMatchObject({ day_of_month: 5, day_changes: [] });
    } finally {
      vi.useRealTimers();
    }
  });

  it("compares the day with the one the form opened on, even when the month turned meanwhile", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const moved = { ...recurring, day_of_month: 5, day_changes: [{ from: "2026-12-01", day: 10 }] };
      vi.setSystemTime(new Date(2026, 10, 30));
      const state = recurringSeriesState(moved);
      vi.setSystemTime(new Date(2026, 11, 1));
      expect(state.dayOfMonth).toBe("5");
      expect(recurringSeriesToBody({ ...state, name: "New" }, moved)).not.toHaveProperty("day_changes");
    } finally {
      vi.useRealTimers();
    }
  });
});
