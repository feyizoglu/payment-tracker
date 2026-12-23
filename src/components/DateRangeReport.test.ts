import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";

vi.mock("react/jsx-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("react/jsx-dev-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("lucide-react", async (load) => (await import("@/test-utils/host")).noIcons(await load()));

import DateRangeReport from "@/components/DateRangeReport";
import { LanguageProvider } from "@/lib/i18n";
import { button, click, field, mount, nodes, shows, textOf, type, unmount } from "@/test-utils/host";
import type { RecurringPayment } from "@/types";

const rent = (isPaid: boolean): RecurringPayment => ({
  id: "r1", team_id: null, user_id: "u1", name: "Rent", currency: "TRY", day_of_month: 20,
  start_month: "2026-08-01", end_month: "2026-09-01", created_at: "",
  entries: [{ id: "e1", recurring_id: "r1", period: "2026-08-01", amount: 500, is_paid: isPaid, paid_at: null, due_date: null, created_at: "" }],
});
const render = (recurrings?: RecurringPayment[], initialLang: "en" | "tr" = "en") =>
  mount(createElement(LanguageProvider, { initialLang }, createElement(DateRangeReport, { payments: [], recurrings, onClose: vi.fn() })));
const months = () => nodes("h3").map((n) => textOf(n.props.children));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 7, 13, 9));
});
afterEach(async () => {
  await unmount();
  vi.useRealTimers();
});

describe("DateRangeReport", () => {
  it("opens on this month and counts an unpaid reminder as left", async () => {
    await render([rent(false)]);
    expect(button("This month").props["aria-pressed"]).toBe(true);
    expect(shows("Rent")).toBe(true);
    expect(shows("₺0.00 paid, ₺500.00 in total")).toBe(true);
  });

  it("counts a paid reminder as paid", async () => {
    await render([rent(true)]);
    expect(shows("₺500.00 paid, ₺500.00 in total")).toBe(true);
  });

  it("splits a longer range by month and names the amounts that are missing", async () => {
    await render([rent(false)]);
    await click("3 months");
    expect(months()).toEqual(["August 2026", "September 2026"]);
    expect(shows("1 payments have no amount yet and are not in the total")).toBe(true);
  });

  it("chooses no preset for hand-picked dates, and shows nothing while one is cleared", async () => {
    await render([rent(false)]);
    await type({ type: "date" }, "2026-08-05");
    expect(button("This month").props["aria-pressed"]).toBe(false);
    await type({ type: "date" }, "");
    expect(field({ type: "date" }).props.value).toBe("");
    expect(shows("No payments in this range")).toBe(true);
  });

  it("renders without reminders", async () => {
    await render(undefined);
    expect(shows("Rent")).toBe(false);
  });

  it("writes the amounts in the selected language", async () => {
    await render([rent(false)], "tr");
    expect(shows("₺0,00 ödendi, toplam ₺500,00")).toBe(true);
  });

  it("names whose payment each row is, and the viewer as You", async () => {
    const people = { u1: { name: "Ada", color: "#10B981" }, u2: { name: "Zeynep", color: "#EF4444" } };
    const recurrings = [rent(false), { ...rent(false), id: "r2", user_id: "u2" }];
    await mount(
      createElement(LanguageProvider, { initialLang: "en" }, createElement(DateRangeReport, { payments: [], recurrings, people, meId: "u1", onClose: vi.fn() }))
    );
    expect([shows("You"), shows("Zeynep"), shows("Ada")]).toEqual([true, true, false]);
  });
});
