import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";

vi.mock("react/jsx-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("react/jsx-dev-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("lucide-react", async (load) => (await import("@/test-utils/host")).noIcons(await load()));

import AmountLinesDialog from "@/components/payments/AmountLinesDialog";
import { LanguageProvider } from "@/lib/i18n";
import { click, field, mount, nodes, Refused, sent, shows, stubFetch, submit, type, unmount } from "@/test-utils/host";
import type { Occurrence, Payment, RecurringPayment } from "@/types";

const rent: RecurringPayment = {
  id: "r-1", team_id: null, user_id: "u-1", name: "Rent", currency: "TRY", day_of_month: 1, start_month: "2026-01-01", end_month: null, created_at: "",
  entries: [{ id: "e", recurring_id: "r-1", period: "2026-03-01", amount: null, amounts: [{ currency: "TRY", amount: 33.333 }], is_paid: false, paid_at: null, due_date: null, created_at: "" }],
};
const occurrence: Occurrence = {
  kind: "recurring", sourceId: "r-1", name: "Rent", currency: "TRY", user_id: "u-1", team_id: null,
  dueDate: new Date(2026, 2, 1), amount: 33.333, isPaid: false, period: "2026-03-01",
};
const calls = { onClose: vi.fn(), onSaved: vi.fn() };
const AMOUNT = { inputMode: "decimal" };
const url = "/api/recurring/r-1/entry";

beforeEach(async () => {
  vi.clearAllMocks();
  await mount(
    createElement(LanguageProvider, { initialLang: "en" }, createElement(AmountLinesDialog, { occurrence, payments: [], recurrings: [rent], ...calls }))
  );
});
afterEach(unmount);

describe("AmountLinesDialog", () => {
  it("adds a second currency and leaves the untouched amount as it was", async () => {
    const fetch = stubFetch(() => ({}));
    await click("Add currency");
    await type(AMOUNT, "1.250,50", 1);
    await type({ "aria-label": "Currency" }, "USD", 1);
    await submit();
    expect(sent(fetch)).toMatchObject({ url, body: { amounts: [{ currency: "TRY", amount: 33.333 }, { currency: "USD", amount: 1250.5 }] } });
    expect(calls.onSaved).toHaveBeenCalledTimes(1);
  });

  it("shows the reason and stays open when the change is refused", async () => {
    const fetch = stubFetch(() => new Refused({ error: "Forbidden" }));
    await submit();
    expect(sent(fetch)).toMatchObject({ url, method: "PUT" });
    expect(shows("Forbidden")).toBe(true);
    expect(calls.onSaved).not.toHaveBeenCalled();
    expect(calls.onClose).not.toHaveBeenCalled();
  });

  it("removes a line, but never the last one", async () => {
    await click("Add currency");
    await click("Delete");
    expect(field(AMOUNT).props.value).toBe("");
    await expect(click("Delete")).rejects.toThrow("no button");
  });

  it("refuses an amount it cannot read", async () => {
    const fetch = stubFetch(() => ({}));
    await type(AMOUNT, "12abc");
    await submit();
    expect(fetch).not.toHaveBeenCalled();
    expect(shows("Amount must be greater than 0")).toBe(true);
  });

  it("leaves an untouched share to the plan when only the date is changed", async () => {
    const plan: Payment = {
      id: "p-1", team_id: null, user_id: "u-1", name: "Loan", amount: 1000, currency: "TRY",
      start_date: "2026-01-15", day_of_month: 15, total_installments: 3, paid_installments: 0, created_at: "",
    };
    const share: Occurrence = {
      kind: "installment", sourceId: "p-1", name: "Loan", currency: "TRY", user_id: "u-1", team_id: null,
      dueDate: new Date(2026, 2, 15), amount: 1000 / 3, isPaid: false, installmentIndex: 2, totalInstallments: 3,
    };
    const fetch = stubFetch(() => ({}));
    await mount(
      createElement(LanguageProvider, { initialLang: "en" }, createElement(AmountLinesDialog, { key: "plan", occurrence: share, payments: [plan], recurrings: [], ...calls }))
    );
    await type({ type: "date" }, "2026-04-02");
    await submit();
    expect(sent(fetch)?.body).toEqual({ installment_index: 2, due_date: "2026-04-02", amounts: [] });
  });

  it("does not store the date when only the amount is changed", async () => {
    const plan: Payment = {
      id: "p-1", team_id: null, user_id: "u-1", name: "Loan", amount: 300, currency: "TRY",
      start_date: "2026-01-15", day_of_month: 15, total_installments: 3, paid_installments: 0, created_at: "",
    };
    const share: Occurrence = {
      kind: "installment", sourceId: "p-1", name: "Loan", currency: "TRY", user_id: "u-1", team_id: null,
      dueDate: new Date(2026, 2, 15), amount: 100, isPaid: false, installmentIndex: 2, totalInstallments: 3,
    };
    const fetch = stubFetch(() => ({}));
    await mount(
      createElement(LanguageProvider, { initialLang: "en" }, createElement(AmountLinesDialog, { key: "plan", occurrence: share, payments: [plan], recurrings: [], ...calls }))
    );
    await type(AMOUNT, "90");
    await submit();
    expect(sent(fetch)?.body).toEqual({ installment_index: 2, due_date: null, amounts: [{ currency: "TRY", amount: 90 }] });
  });

  it("asks about the later months once the monthly amount is changed, and sends it from this month on", async () => {
    const dues: RecurringPayment = { ...rent, entries: [], amount_changes: [{ from: "2026-01-01", amount: 1000, currency: "TRY" }] };
    const month: Occurrence = { ...occurrence, amount: 1000, seriesAmount: { currency: "TRY", amount: 1000 }, amountFromSeries: true };
    const fetch = stubFetch(() => ({}));
    await mount(
      createElement(LanguageProvider, { initialLang: "en" }, createElement(AmountLinesDialog, { key: "dues", occurrence: month, payments: [], recurrings: [dues], ...calls }))
    );
    expect(nodes("fieldset")).toHaveLength(0);
    await type(AMOUNT, "1200");
    expect(shows("Apply the change to")).toBe(true);
    await type({ type: "radio" }, "on", 1);
    await submit();
    expect(sent(fetch)).toEqual({ url: "/api/recurring/r-1/day-forward", method: "PUT", body: { period: "2026-03-01", amount: 1200, amount_currency: "TRY" } });
  });

  it("goes back to the usual day without looking at the amounts", async () => {
    const fetch = stubFetch(() => ({}));
    await type(AMOUNT, "12abc");
    await click("Reset day");
    expect(sent(fetch)).toEqual({ url, method: "PUT", body: { period: "2026-03-01", due_date: null } });
  });
});
