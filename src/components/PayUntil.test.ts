import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";

vi.mock("react/jsx-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("react/jsx-dev-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("lucide-react", async (load) => (await import("@/test-utils/host")).noIcons(await load()));

import PayUntil from "@/components/PayUntil";
import { LanguageProvider } from "@/lib/i18n";
import { field, mount, shows, type, unmount } from "@/test-utils/host";
import type { Payment, RecurringPayment } from "@/types";

const loan: Payment = {
  id: "p-1", team_id: null, user_id: "u-1", name: "Loan", amount: 1200, currency: "TRY",
  start_date: "2026-12-28", day_of_month: 28, total_installments: 12, paid_installments: 0, created_at: "",
};
const power: RecurringPayment = {
  id: "r-1", team_id: null, user_id: "u-1", name: "Power", currency: "TRY", day_of_month: 30,
  start_month: "2026-12-01", end_month: "2026-12-01", created_at: "", entries: [],
};
const render = (recurrings: RecurringPayment[] = []) =>
  mount(createElement(LanguageProvider, { initialLang: "en" }, createElement(PayUntil, { payments: [loan], recurrings })));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 22, 9));
});
afterEach(async () => {
  await unmount();
  vi.useRealTimers();
});

describe("PayUntil", () => {
  it("adds up what is due by the end of the month", async () => {
    await render();
    expect(field({ type: "date" }).props.value).toBe("2026-12-31");
    expect(shows("₺100.00")).toBe(true);
    expect(shows("1 payment")).toBe(true);
  });

  it("follows the date, and says when nothing is due by then", async () => {
    await render();
    await type({ type: "date" }, "2027-01-31");
    expect(shows("₺200.00")).toBe(true);
    await type({ type: "date" }, "");
    expect(shows("₺0.00")).toBe(true);
    expect(shows("No upcoming payments until this date")).toBe(true);
  });

  it("names the payments whose amount is not known yet", async () => {
    await render([power]);
    expect(shows("2 payments, 1 without an amount")).toBe(true);
  });

  it("names a single payment whose amount is not known", async () => {
    await mount(createElement(LanguageProvider, { initialLang: "en" }, createElement(PayUntil, { payments: [], recurrings: [power] })));
    expect(shows("1 payment, without an amount")).toBe(true);
  });

  it("counts a payment made in two currencies once", async () => {
    const amounts = [{ currency: "TRY", amount: 50 }, { currency: "USD", amount: 5 }];
    const entry = { id: "e-1", recurring_id: "r-1", period: "2026-12-01", amount: null, amounts, is_paid: false, paid_at: null, due_date: null, created_at: "" };
    await render([{ ...power, entries: [entry] }]);
    expect(shows("₺150.00 + $5.00")).toBe(true);
    expect(shows("2 payments")).toBe(true);
  });
});
