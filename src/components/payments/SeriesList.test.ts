import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";

vi.mock("react/jsx-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("react/jsx-dev-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("lucide-react", async (load) => (await import("@/test-utils/host")).noIcons(await load()));

import SeriesList from "@/components/payments/SeriesList";
import { LanguageProvider } from "@/lib/i18n";
import { savingKey } from "@/lib/occurrences";
import { click, field, mount, nodes, Refused, sent, shows, stubFetch, submit, type, unmount } from "@/test-utils/host";
import type { Occurrence, Payment, RecurringPayment, Team } from "@/types";

const loan: Payment = {
  id: "p-1", team_id: null, user_id: "u-1", name: "Loan", amount: 1200, currency: "TRY",
  start_date: "2026-01-15", day_of_month: 15, total_installments: 3, paid_installments: 2, created_at: "",
};
const power: RecurringPayment = {
  id: "r-1", team_id: "home", user_id: "u-2", name: "Power", currency: "TRY", day_of_month: 24,
  start_month: "2026-11-01", end_month: "2027-02-01", created_at: "", entries: [],
};
const home = (role: string) => ({ id: "home", name: "Home", members: [{ team_id: "home", user_id: "u-1", role }] }) as unknown as Team;
const onChanged = vi.fn();
const onTogglePaid = vi.fn<(o: Occurrence) => void>();
const render = (over: { payments?: Payment[]; recurrings?: RecurringPayment[]; teams?: Team[]; busyKeys?: string[] } = {}) =>
  mount(
    createElement(
      LanguageProvider,
      { initialLang: "en" },
      createElement(SeriesList, { payments: [loan], recurrings: [power], teams: [home("member")], people: {}, meId: "u-1", busyKeys: [], onTogglePaid, onChanged, ...over })
    )
  );
const canEdit = (name: string) => nodes("button").some((n) => n.props["aria-label"] === `${name}: Edit the whole series`);

beforeEach(() => vi.clearAllMocks());
afterEach(unmount);

describe("SeriesList", () => {
  it("lets a series be changed by the one who owns it or owns its team", async () => {
    await render();
    expect([canEdit("Loan"), canEdit("Power")]).toEqual([true, false]);
    await render({ teams: [home("owner")] });
    expect(canEdit("Power")).toBe(true);
  });

  it("ticks one installment from the opened plan, and waits while the plan is being saved", async () => {
    const tick = () => nodes("button").find((n) => n.props["aria-label"] === "15 Mar 2026: mark as paid")!;
    await render();
    await click("Loan: Number of Installments");
    await click("15 Mar 2026: mark as paid");
    expect(onTogglePaid).toHaveBeenCalledWith(expect.objectContaining({ sourceId: "p-1", installmentIndex: 2, isPaid: false }));
    await render({ busyKeys: [savingKey(onTogglePaid.mock.calls[0][0])] });
    expect(tick().props.disabled).toBe(true);
  });

  it("does not offer the ticks of someone else's plan", async () => {
    await render({ payments: [{ ...loan, user_id: "u-2" }] });
    await click("Loan: Number of Installments");
    await expect(click("15 Mar 2026: mark as paid")).rejects.toThrow("is disabled");
  });

  it("shows what is left of a plan in each currency", async () => {
    const override = {
      id: "o-1", payment_id: "p-1", installment_index: 1, due_date: null, amount: null, created_at: "",
      amounts: [{ currency: "USD", amount: 50 }],
    };
    await render({ payments: [{ ...loan, paid_installments: 1, overrides: [override] }] });
    expect(shows("₺400.00 + $50.00 left")).toBe(true);
  });

  it("shows the monthly amount, and changes it from this month on", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 25));
    try {
      const fetch = stubFetch(() => ({}));
      await render({ payments: [], teams: [home("owner")], recurrings: [{ ...power, amount_changes: [{ from: "2026-11-01", amount: 1000, currency: "TRY" }] }] });
      expect(shows("₺1,000.00/mo")).toBe(true);
      await click("Power: Edit the whole series");
      expect(shows("A new amount counts from December 2026. Earlier months stay as they are.")).toBe(true);
      await type({ inputMode: "decimal" }, "1.200");
      await submit();
      expect(sent(fetch)?.body).toMatchObject({ amount: 1200, amount_from: "2026-12-01" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("names the month a first monthly amount counts from", async () => {
    await render({ payments: [], teams: [home("owner")], recurrings: [{ ...power, start_month: "2030-01-01", end_month: null }] });
    await click("Power: Edit the whole series");
    expect(shows("A new amount counts from January 2030. Earlier months stay as they are.")).toBe(true);
  });

  it("edits a plan, but not below what is already paid", async () => {
    const fetch = stubFetch(() => ({}));
    await render();
    await click("Loan: Edit the whole series");
    await type({ type: "number" }, "1");
    await submit();
    expect(sent(fetch)).toBeUndefined();
    await type({ type: "number" }, "4");
    await type({ inputMode: "decimal" }, "2.400,00");
    expect(shows("₺600.00")).toBe(true);
    await submit();
    expect(sent(fetch)).toEqual({
      url: "/api/payments/p-1",
      method: "PATCH",
      body: { name: "Loan", amount: 2400, currency: "TRY", total_installments: 4 },
    });
  });

  it("moves a plan to another bank", async () => {
    const fetch = stubFetch(() => ({}));
    await render({ payments: [{ ...loan, bank: "teb" }] });
    await click("Loan: Edit the whole series");
    expect(field({ name: "bank" }).props.value).toBe("teb");
    await type({ name: "bank" }, "qnb");
    await submit();
    expect(sent(fetch)).toMatchObject({ url: "/api/payments/p-1", method: "PATCH", body: { bank: "qnb" } });
  });

  it("keeps the series dialog open with the reason when the edit is refused", async () => {
    const fetch = stubFetch(() => new Refused({ error: "Forbidden" }));
    await render();
    await click("Loan: Edit the whole series");
    await submit();
    expect(sent(fetch)).toMatchObject({ url: "/api/payments/p-1", method: "PATCH" });
    expect(shows("Forbidden")).toBe(true);
    expect(shows("Edit Payment")).toBe(true);
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("clears a reminder's end month", async () => {
    const fetch = stubFetch(() => ({}));
    await render({ teams: [home("owner")] });
    await click("Power: Edit the whole series");
    expect(field({ type: "month" }).props.value).toBe("2027-02");
    await type({ type: "month" }, "");
    await submit();
    expect(sent(fetch)).toMatchObject({ url: "/api/recurring/r-1", body: { day_of_month: 24, end_month: null } });
  });

  it("clears a reminder's bank", async () => {
    const fetch = stubFetch(() => ({}));
    await render({ teams: [home("owner")], recurrings: [{ ...power, bank: "teb" }] });
    await click("Power: Edit the whole series");
    expect(field({ name: "bank" }).props.value).toBe("teb");
    await type({ name: "bank" }, "");
    await submit();
    expect(sent(fetch)).toMatchObject({ url: "/api/recurring/r-1", method: "PATCH", body: { bank: null } });
  });

  it("shows and edits the day a reminder falls on now, not the one it started with", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 23));
    try {
      const fetch = stubFetch(() => ({}));
      const moved = { ...power, day_changes: [{ from: "2026-12-01", day: 10 }, { from: "2027-01-01", day: 12 }] };
      await render({ teams: [home("owner")], recurrings: [moved] });
      expect(shows("Day 10 of every month")).toBe(true);
      await click("Power: Edit the whole series");
      expect(field({ type: "number" }).props.value).toBe("10");
      await type({ type: "number" }, "15");
      await submit();
      expect(sent(fetch)?.body).toMatchObject({ day_of_month: 15, day_changes: [] });
    } finally {
      vi.useRealTimers();
    }
  });

  it("deletes a series after it is confirmed and says so when it is refused", async () => {
    const fetch = stubFetch(() => new Refused({ error: "Forbidden" }));
    await render();
    await click("Loan: Delete series");
    expect(sent(fetch)).toBeUndefined();
    await click("Delete series");
    expect(sent(fetch)).toMatchObject({ url: "/api/payments/p-1", method: "DELETE" });
    expect(shows("Forbidden")).toBe(true);
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("says when there is nothing yet", async () => {
    await render({ payments: [], recurrings: [] });
    expect(shows("No payments found")).toBe(true);
  });
});
