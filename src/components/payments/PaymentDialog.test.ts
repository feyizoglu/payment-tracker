import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";

vi.mock("react/jsx-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("react/jsx-dev-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("lucide-react", async (load) => (await import("@/test-utils/host")).noIcons(await load()));

import PaymentDialog, { type DialogTarget } from "@/components/payments/PaymentDialog";
import { LanguageProvider } from "@/lib/i18n";
import { button, click, mount, nodes, Refused, sent, shows, stubFetch, submit, type, unmount } from "@/test-utils/host";
import type { Occurrence, Payment } from "@/types";

const loan: Payment = {
  id: "p-1", team_id: null, user_id: "u-1", name: "Loan", amount: 1200, currency: "TRY",
  start_date: "2026-01-15", day_of_month: 15, total_installments: 12, paid_installments: 2, created_at: "",
};
const installment: Occurrence = {
  kind: "installment", sourceId: "p-1", name: "Loan", currency: "TRY", user_id: "u-1", team_id: null,
  dueDate: new Date(2026, 2, 15), amount: 100, isPaid: false, installmentIndex: 2, totalInstallments: 12,
};
const bill: Occurrence = {
  kind: "recurring", sourceId: "r-1", name: "Power", currency: "TRY", user_id: "u-1", team_id: null,
  dueDate: new Date(2026, 2, 24), amount: null, isPaid: false, period: "2026-03-01",
};
const calls = { onClose: vi.fn(), onTogglePaid: vi.fn(), onChanged: vi.fn(), onEditSeries: vi.fn(), onMoreOptions: vi.fn() };
const open = (target: DialogTarget, toggling = false, canManage = true) =>
  mount(createElement(LanguageProvider, { initialLang: "en" }, createElement(PaymentDialog, { target, place: "Personal, You", toggling, canManage, ...calls })));
const AMOUNT = { inputMode: "decimal" };

beforeEach(() => vi.clearAllMocks());
afterEach(unmount);

describe("PaymentDialog", () => {
  it("shows the amount, the place in the plan and what is left of it", async () => {
    await open({ occurrence: installment, lines: [installment], payment: loan });
    for (const text of ["₺100.00", "Installment 3 of 12", "10 left, ₺1,000.00", "15 March 2026, Personal, You"]) expect(shows(text)).toBe(true);
  });

  it("links to the payment's bank, also while the amount is still asked for", async () => {
    await open({ occurrence: { ...installment, bank: "garanti" }, lines: [installment], payment: loan });
    expect(nodes("a").map((n) => [n.props.href, n.props.children])).toEqual([["https://www.garantibbva.com.tr", "Open the Garanti BBVA website"]]);
    await unmount();
    await open({ occurrence: { ...bill, bank: "teb" }, lines: [bill] });
    expect(nodes("a").map((n) => n.props.href)).toEqual(["https://www.teb.com.tr"]);
    await unmount();
    await open({ occurrence: installment, lines: [installment], payment: loan });
    expect(nodes("a")).toEqual([]);
  });

  it("closes and marks the payment paid, but not while another tick is being saved", async () => {
    await open({ occurrence: installment, lines: [installment], payment: loan }, true);
    expect(button("Mark as paid").props.disabled).toBe(true);
    await open({ occurrence: installment, lines: [installment], payment: loan });
    await click("Mark as paid");
    expect(calls.onClose).toHaveBeenCalledTimes(1);
    expect(calls.onTogglePaid).toHaveBeenCalledWith(installment);
  });

  it("saves a new amount and date for this installment only", async () => {
    const fetch = stubFetch(() => ({}));
    await open({ occurrence: installment, lines: [installment], payment: loan });
    await click("Edit this installment");
    await type(AMOUNT, "1.250,50");
    await type({ type: "date" }, "2026-04-02");
    await submit();
    expect(sent(fetch)).toEqual({
      url: "/api/payments/p-1/override",
      method: "PUT",
      body: { installment_index: 2, due_date: "2026-04-02", amounts: [{ currency: "TRY", amount: 1250.5 }] },
    });
    expect(calls.onChanged).toHaveBeenCalledTimes(1);
  });

  it("keeps the exact amount when only the date is changed", async () => {
    const fetch = stubFetch(() => ({}));
    const third = { ...installment, amount: 12.345 };
    const override = { id: "o-1", payment_id: "p-1", installment_index: 2, due_date: null, amount: 12.345, created_at: "" };
    await open({ occurrence: third, lines: [third], payment: { ...loan, overrides: [override] } });
    await click("Edit this installment");
    await type({ type: "date" }, "2026-04-02");
    await submit();
    expect(sent(fetch)?.body).toMatchObject({ due_date: "2026-04-02", amounts: [{ currency: "TRY", amount: 12.345 }] });
  });

  it("leaves the share to the plan when only the date is changed", async () => {
    const fetch = stubFetch(() => ({}));
    const uneven = { ...installment, amount: 1000 / 3 };
    await open({ occurrence: uneven, lines: [uneven], payment: { ...loan, amount: 1000, total_installments: 3 } });
    await click("Edit this installment");
    await type({ type: "date" }, "2026-04-02");
    await submit();
    expect(sent(fetch)?.body).toEqual({ installment_index: 2, due_date: "2026-04-02", amounts: [] });
  });

  it("does not store the date when only the amount is changed", async () => {
    const fetch = stubFetch(() => ({}));
    await open({ occurrence: installment, lines: [installment], payment: loan });
    await click("Edit this installment");
    await type(AMOUNT, "90");
    await submit();
    expect(sent(fetch)?.body).toEqual({ installment_index: 2, due_date: null, amounts: [{ currency: "TRY", amount: 90 }] });
  });

  it("asks about the later installments only for a day change", async () => {
    const fetch = stubFetch(() => ({}));
    await open({ occurrence: installment, lines: [installment], payment: loan });
    await click("Edit this installment");
    expect(nodes("fieldset")).toHaveLength(0);
    await type({ type: "date" }, "2026-03-20");
    await type(AMOUNT, "120");
    expect(shows("Apply the day change to")).toBe(true);
    await type({ type: "radio" }, "on", 1);
    await submit();
    expect(sent(fetch)).toMatchObject({ url: "/api/payments/p-1/day-forward", body: { day: 20 } });
  });

  it("asks about the later months for a new monthly amount, and not for a bill's", async () => {
    const dues = { ...bill, amount: 1000, seriesAmount: { currency: "TRY", amount: 1000 }, amountFromSeries: true };
    await open({ occurrence: bill, lines: [bill] });
    await type(AMOUNT, "1200");
    expect(nodes("fieldset")).toHaveLength(0);
    await unmount();
    const fetch = stubFetch(() => ({}));
    await open({ occurrence: dues, lines: [dues] });
    await click("Edit this month");
    expect(nodes("fieldset")).toHaveLength(0);
    await type(AMOUNT, "1200");
    expect(shows("Apply the change to")).toBe(true);
    await type({ type: "radio" }, "on", 1);
    await submit();
    expect(sent(fetch)).toMatchObject({ url: "/api/recurring/r-1/day-forward", body: { period: "2026-03-01", amount: 1200, amount_currency: "TRY" } });
  });

  it("opens on the amount when the month has none, and refuses an empty one", async () => {
    const fetch = stubFetch(() => ({}));
    await open({ occurrence: bill, lines: [bill] });
    await submit();
    expect(fetch).not.toHaveBeenCalled();
    expect(shows("Amount must be greater than 0")).toBe(true);
  });

  it("moves a month without an amount to another day", async () => {
    const fetch = stubFetch(() => ({}));
    await open({ occurrence: bill, lines: [bill] });
    await type({ type: "date" }, "2026-03-28");
    await submit();
    expect(sent(fetch)).toEqual({ url: "/api/recurring/r-1/entry", method: "PUT", body: { period: "2026-03-01", due_date: "2026-03-28" } });
  });

  it("keeps the exact amount of a month when only its date is changed", async () => {
    const fetch = stubFetch(() => ({}));
    const billed = { ...bill, amount: 12.345 };
    await open({ occurrence: billed, lines: [billed] });
    await click("Edit this month");
    await type({ type: "date" }, "2026-03-28");
    await submit();
    expect(sent(fetch)).toEqual({
      url: "/api/recurring/r-1/entry",
      method: "PUT",
      body: { period: "2026-03-01", due_date: "2026-03-28", amounts: [{ currency: "TRY", amount: 12.345 }] },
    });
  });

  it("marks a month without an amount paid or unpaid", async () => {
    await open({ occurrence: bill, lines: [bill] });
    await click("Mark as paid");
    expect(calls.onTogglePaid).toHaveBeenCalledWith(bill);
    expect(calls.onClose).toHaveBeenCalledTimes(1);
    const paid = { ...bill, isPaid: true };
    await open({ occurrence: paid, lines: [paid] });
    expect(button("Mark as unpaid").props.disabled).toBe(false);
  });

  it("does not mark a month paid over an amount that is not saved yet", async () => {
    await open({ occurrence: bill, lines: [bill] });
    await type(AMOUNT, "1.250");
    expect(button("Mark as paid").props.disabled).toBe(true);
    await type(AMOUNT, "");
    expect(button("Mark as paid").props.disabled).toBe(false);
  });

  it("only shows someone else's payment", async () => {
    const actions = () => nodes("button").map((n) => n.props["aria-label"] ?? "");
    await open({ occurrence: installment, lines: [installment], payment: loan }, false, false);
    expect(shows("Installment 3 of 12")).toBe(true);
    expect(actions()).toEqual(["Close"]);
    await open({ occurrence: bill, lines: [bill] }, false, false);
    expect(nodes("form")).toHaveLength(0);
    expect(actions()).toEqual(["Close"]);
  });

  it("sends a payment in several currencies to the full form", async () => {
    await open({ occurrence: installment, lines: [installment, { ...installment, currency: "USD", amount: 5 }], payment: loan });
    expect(shows("₺100.00 + $5.00")).toBe(true);
    await click("Edit this installment");
    expect(calls.onMoreOptions).toHaveBeenCalledWith(installment);
  });

  it("deletes the series only after it is confirmed, and stays open when that is refused", async () => {
    const fetch = stubFetch(() => new Refused({ error: "Forbidden" }));
    await open({ occurrence: bill, lines: [bill] });
    await click("Delete series");
    expect(fetch).not.toHaveBeenCalled();
    await click("Delete series");
    expect(sent(fetch)).toMatchObject({ url: "/api/recurring/r-1", method: "DELETE" });
    expect(shows("Forbidden")).toBe(true);
    expect(calls.onClose).not.toHaveBeenCalled();
  });

  it("cannot be closed while a save is running", async () => {
    stubFetch(() => new Promise(() => undefined));
    await open({ occurrence: installment, lines: [installment], payment: loan });
    await click("Edit this installment");
    await submit();
    await click("Close");
    await click("Add another currency or reset");
    expect(calls.onClose).not.toHaveBeenCalled();
  });
});
