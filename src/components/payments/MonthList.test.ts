import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";

vi.mock("react/jsx-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("react/jsx-dev-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("lucide-react", async (load) => (await import("@/test-utils/host")).noIcons(await load()));

import MonthList from "@/components/payments/MonthList";
import { LanguageProvider } from "@/lib/i18n";
import { savingKey } from "@/lib/occurrences";
import { mount, nodes, shows, unmount } from "@/test-utils/host";
import type { Occurrence } from "@/types";

const loan: Occurrence = {
  kind: "installment", sourceId: "p-1", name: "Loan", currency: "TRY", user_id: "u-1", team_id: null,
  dueDate: new Date(2026, 2, 15), amount: 100, isPaid: false, installmentIndex: 2, totalInstallments: 12,
};
const loanUsd: Occurrence = { ...loan, name: "Loan USD", currency: "USD", amount: 5 };
const car: Occurrence = { ...loan, sourceId: "p-2", name: "Car", dueDate: new Date(2026, 2, 20), installmentIndex: 0 };

const render = (busyKeys: string[]) =>
  mount(
    createElement(
      LanguageProvider,
      { initialLang: "en" },
      createElement(MonthList, {
        year: 2026, month: 2, occurrences: [loan, loanUsd, car], people: {}, meId: "u-1", busyKeys, onTogglePaid: vi.fn(), onOpen: vi.fn(),
      })
    )
  );
const disabled = (name: string) => nodes("button").find((n) => n.props["aria-label"] === `${name}: mark as paid`)?.props.disabled;

afterEach(unmount);

describe("MonthList", () => {
  it("does not offer the tick of someone else's payment", async () => {
    await mount(
      createElement(
        LanguageProvider,
        { initialLang: "en" },
        createElement(MonthList, {
          year: 2026, month: 2, occurrences: [loan, { ...car, user_id: "u-2" }], people: {}, meId: "u-1", busyKeys: [], onTogglePaid: vi.fn(), onOpen: vi.fn(),
        })
      )
    );
    expect([disabled("Loan"), disabled("Car")]).toEqual([false, true]);
  });

  it("asks for a missing amount only on the reader's own payment", async () => {
    const shown = async (user_id: string) => {
      await mount(
        createElement(
          LanguageProvider,
          { initialLang: "en" },
          createElement(MonthList, {
            year: 2026, month: 2, occurrences: [{ ...loan, amount: null, user_id }], people: {}, meId: "u-1", busyKeys: [], onTogglePaid: vi.fn(), onOpen: vi.fn(),
          })
        )
      );
      return [shows("Enter amount"), shows("No amount")];
    };
    expect(await shown("u-1")).toEqual([true, false]);
    await unmount();
    expect(await shown("u-2")).toEqual([false, true]);
  });

  it("holds every row of the plan being saved and leaves the other plans free", async () => {
    await render([savingKey(loan)]);
    expect([disabled("Loan"), disabled("Loan USD"), disabled("Car")]).toEqual([true, true, false]);
  });

  it("counts a paid payment made in two currencies once", async () => {
    const paid = [loan, loanUsd].map((o) => ({ ...o, isPaid: true }));
    await mount(
      createElement(
        LanguageProvider,
        { initialLang: "en" },
        createElement(MonthList, {
          year: 2026, month: 2, occurrences: paid, people: {}, meId: "u-1", busyKeys: [], onTogglePaid: vi.fn(), onOpen: vi.fn(),
        })
      )
    );
    expect(shows("Paid (1)")).toBe(true);
  });
});
