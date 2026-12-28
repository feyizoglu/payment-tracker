import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";

vi.mock("react/jsx-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("react/jsx-dev-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("lucide-react", async (load) => (await import("@/test-utils/host")).noIcons(await load()));

import MonthCalendar from "@/components/payments/MonthCalendar";
import { LanguageProvider } from "@/lib/i18n";
import { click, mount, nodes, shows, textOf, unmount } from "@/test-utils/host";
import type { Occurrence } from "@/types";

const loan: Occurrence = {
  kind: "installment", sourceId: "p-1", name: "Loan", currency: "TRY", user_id: "u-1", team_id: null,
  dueDate: new Date(2026, 2, 15), amount: 100, isPaid: false, installmentIndex: 2, totalInstallments: 12,
};
const bill: Occurrence = {
  kind: "recurring", sourceId: "r-1", name: "Power", currency: "TRY", user_id: "u-1", team_id: null,
  dueDate: new Date(2026, 2, 24), amount: null, isPaid: false, period: "2026-03-01",
};
const people = { "u-1": { name: "Ada", color: "#10B981" }, "u-2": { name: "Cansu", color: "#3B82F6" } };
const calls = { onSelectDay: vi.fn(), onOpen: vi.fn() };
const render = (day: Date, occurrences = [loan, bill]) =>
  mount(
    createElement(
      LanguageProvider,
      { initialLang: "en" },
      createElement(MonthCalendar, { year: 2026, month: 2, people, meId: "u-1", occurrences, day, ...calls })
    )
  );

beforeEach(() => vi.clearAllMocks());
afterEach(unmount);

describe("MonthCalendar", () => {
  it("opens a payment tapped in the selected day's list", async () => {
    await render(new Date(2026, 2, 15));
    await click("Loan");
    expect(calls.onOpen).toHaveBeenCalledWith(loan);
  });

  it("lets the days of the neighbouring months be chosen", async () => {
    await render(new Date(2026, 2, 15));
    const next = nodes("button").find((n) => n.props["aria-label"] === "1 April")!;
    expect(next.props.disabled).toBeFalsy();
    (next.props.onClick as () => void)();
    expect(calls.onSelectDay).toHaveBeenCalledWith(new Date(2026, 3, 1));
  });

  it("says when the selected day has no payments", async () => {
    await render(new Date(2026, 2, 10));
    expect(shows("No payments on this day")).toBe(true);
  });

  it("asks for the amount of a payment that has none", async () => {
    await render(new Date(2026, 2, 24));
    expect(shows("Enter amount")).toBe(true);
    expect(shows("No payments on this day")).toBe(false);
  });

  it("does not ask for the amount of someone else's payment", async () => {
    await render(new Date(2026, 2, 24), [{ ...bill, user_id: "u-2" }]);
    expect([shows("No amount"), shows("Enter amount")]).toEqual([true, false]);
  });

  it("tints a shared day with both people's colours, the user first, and names them", async () => {
    await render(new Date(2026, 2, 15), [{ ...loan, user_id: "u-2" }, { ...loan, sourceId: "p-2" }]);
    const tints = nodes("span").filter((n) => n.props["data-payer"]);
    expect(tints.map((n) => (n.props.style as { backgroundColor: string }).backgroundColor)).toEqual(["#10B981", "#3B82F6"]);
    expect([shows("You"), shows("Cansu")]).toEqual([true, true]);
  });

  it("names the month's payers with their colours in the key when the selected day is empty", async () => {
    await render(new Date(2026, 2, 10), [{ ...loan, user_id: "u-2" }, { ...loan, sourceId: "p-2" }]);
    const swatches = nodes("span").filter((n) => n.props.style && !n.props["data-payer"]);
    expect(swatches.map((n) => [textOf(n.props.children), (n.props.style as { backgroundColor: string }).backgroundColor])).toEqual([
      ["A", "#10B981"],
      ["C", "#3B82F6"],
    ]);
    expect([shows("You"), shows("Cansu")]).toEqual([true, true]);
  });

  it("outlines today only", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 2, 12, 12) });
    try {
      await render(new Date(2026, 2, 15));
    } finally {
      vi.useRealTimers();
    }
    const outlined = nodes("span").filter((n) => {
      const [layer] = [n.props.children].flat() as { props?: { className?: string } }[];
      return layer?.props?.className?.includes("border-2 border-blue-600");
    });
    expect(outlined.map((n) => textOf(n.props.children))).toEqual(["12"]);
  });

  it("names the owner of each payment on the selected day", async () => {
    await render(new Date(2026, 2, 15), [loan]);
    expect(nodes("span").filter((n) => n.props.children === "You")).toHaveLength(1);
  });

  it("counts a payment made in two currencies once", async () => {
    await render(new Date(2026, 2, 15), [loan, { ...loan, currency: "USD", amount: 5 }]);
    expect(nodes("button").map((n) => n.props["aria-label"])).toContain("15 March, 1 payment");
  });
});
