import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRequire } from "node:module";
import { act, createElement } from "react";
import type { Occurrence, Team } from "@ptracker/shared/types";

const state = vi.hoisted(() => ({
  texts: [] as { className?: string; children?: unknown }[],
  rows: [] as string[],
  busy: [] as [string, string, boolean][],
  canManage: [] as boolean[],
  toggle: null as null | { accessibilityState: { expanded: boolean }; onPress: () => void },
}));

vi.mock("react-native", async () => {
  const { Fragment, createElement: h } = await import("react");
  const pass = ({ children }: { children?: unknown }) => h(Fragment, null, children as never);
  return {
    Pressable: (props: NonNullable<typeof state.toggle> & { children?: unknown }) => {
      state.toggle = props;
      return h(Fragment, null, props.children as never);
    },
    Text: (props: { className?: string; children?: unknown }) => {
      state.texts.push(props);
      return null;
    },
    View: pass,
  };
});
vi.mock("@ptracker/shared/i18n", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ptracker/shared/i18n")>();
  return { ...actual, useLang: () => ({ lang: "en", t: actual.translationsFor("en") }) };
});
vi.mock("@/components/ui/icon", () => ({ Icon: () => null }));
vi.mock("@/components/occurrence-row", () => ({
  OccurrenceRow: ({ occurrence, busy, canManage }: { occurrence: Occurrence; busy: boolean; canManage: boolean }) => {
    state.rows.push(occurrence.name);
    state.busy.push([occurrence.name, occurrence.currency, busy]);
    state.canManage.push(canManage);
    return null;
  },
}));

import { MonthList } from "@/components/month-list";
import { savingKey } from "@/lib/occurrences";

interface Root {
  render(node: unknown): void;
  unmount(): void;
}
const { createRoot } = createRequire(import.meta.url)("react-dom/client") as {
  createRoot: (container: unknown) => Root;
};

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;

function container() {
  const listeners = { addEventListener: () => undefined, removeEventListener: () => undefined };
  return { nodeType: 1, nodeName: "DIV", tagName: "DIV", ownerDocument: { nodeType: 9, ...listeners }, ...listeners };
}

function occ(name: string, day: number, over: Partial<Occurrence> = {}): Occurrence {
  return {
    kind: "recurring", sourceId: name, name, currency: "TRY", user_id: "u1", team_id: null,
    dueDate: new Date(2026, 11, day), amount: 100, isPaid: false, period: `2026-12-${day}`, ...over,
  };
}

async function render(
  occurrences: Occurrence[],
  month = 11,
  busyKeys: string[] = [],
  access: { meId?: string; teams: Team[] } = { teams: [] }
) {
  state.texts = [];
  state.rows = [];
  state.busy = [];
  state.canManage = [];
  state.toggle = null;
  if (!root) root = createRoot(container());
  await act(async () =>
    root?.render(
      createElement(MonthList, {
        year: 2026, month, occurrences, people: {}, busyKeys, ...access, onTogglePaid: vi.fn(), onOpen: vi.fn(),
      })
    )
  );
}

const children = () => state.texts.map((t) => t.children);

beforeEach(() => {
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 22, 12));
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("MonthList urgency groups", () => {
  const month = [
    occ("Gym", 15, { amount: 100 }),
    occ("Phone", 26, { amount: 200 }),
    occ("Rent", 30, { amount: 300 }),
    occ("Cloud", 31, { amount: 10, currency: "USD" }),
  ];

  it("titles the current month's groups by urgency, each with its own sum", async () => {
    await render(month);
    expect(children()).toEqual(["Overdue", "₺100.00", "This week", "₺200.00", "By month end", "₺300.00 + $10.00"]);
  });

  it("draws two amounts in the same currency as two rows", async () => {
    const problems = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await render([occ("Phone", 26), occ("Phone", 26, { amount: 50 })]);
    expect(problems).not.toHaveBeenCalled();
    problems.mockRestore();
  });

  it("colours the late group red and the others dark", async () => {
    await render(month);
    const title = (text: string) => state.texts.find((t) => t.children === text)?.className;
    expect(title("Overdue")).toContain("text-red-700");
    expect(title("This week")).toContain("text-gray-900");
    expect(title("By month end")).toContain("text-gray-900");
  });

  it("colours a past month's unpaid group red", async () => {
    await render([occ("Gym", 15, { dueDate: new Date(2026, 10, 15) })], 10);
    const unpaid = state.texts.find((t) => t.children === "Unpaid");
    expect(unpaid?.className).toContain("text-red-700");
  });
});

describe("MonthList busy rows", () => {
  it("holds every row of the plan being saved and leaves the other plans free", async () => {
    const loan = occ("Loan", 26, { kind: "installment", sourceId: "p-1", period: undefined, installmentIndex: 2, totalInstallments: 12 });
    const loanUsd = { ...loan, currency: "USD", amount: 5 };
    const car = occ("Car", 28, { kind: "installment", sourceId: "p-2", period: undefined, installmentIndex: 0, totalInstallments: 6 });
    await render([loan, loanUsd, car], 11, [savingKey(loan)]);
    expect(state.busy).toEqual([
      ["Loan", "TRY", true],
      ["Loan", "USD", true],
      ["Car", "TRY", false],
    ]);
  });
});

describe("MonthList row access", () => {
  const team = (id: string, role: "owner" | "member"): Team => ({
    id, name: id, created_by: "u2", created_at: "2026-01-01",
    members: [{ team_id: id, user_id: "me", role, joined_at: "2026-01-01" }],
  });

  it("lets the user manage their own rows and the rows of teams they own, not those of teams they only joined", async () => {
    await render(
      [
        occ("Mine", 26, { user_id: "me" }),
        occ("Joined", 27, { user_id: "u2", team_id: "t-member" }),
        occ("Owned", 28, { user_id: "u2", team_id: "t-owner" }),
      ],
      11,
      [],
      { meId: "me", teams: [team("t-member", "member"), team("t-owner", "owner")] }
    );
    expect(state.rows).toEqual(["Mine", "Joined", "Owned"]);
    expect(state.canManage).toEqual([true, false, true]);
  });
});

describe("MonthList paid group", () => {
  const month = [
    occ("Water", 5, { amount: 25, isPaid: true }),
    occ("Power", 10, { amount: 50, isPaid: true }),
    occ("Phone", 26, { amount: 200 }),
  ];

  it("shows the paid count and sum with its rows folded away", async () => {
    await render(month);
    expect(children()).toContain("Paid (2)");
    expect(children()).toContain("₺75.00");
    expect(state.rows).toEqual(["Phone"]);
    expect(state.toggle?.accessibilityState.expanded).toBe(false);
  });

  it("counts a payment made in two currencies once", async () => {
    await render([...month, occ("Power", 10, { amount: 5, currency: "USD", isPaid: true })]);
    expect(children()).toContain("Paid (2)");
  });

  it("opens the paid rows on press", async () => {
    await render(month);
    state.rows = [];
    await act(async () => state.toggle!.onPress());
    expect(state.rows).toEqual(["Phone", "Water", "Power"]);
    expect(state.toggle?.accessibilityState.expanded).toBe(true);
  });
});

describe("MonthList empty month", () => {
  it("says the month has no payments", async () => {
    await render([]);
    expect(children()).toEqual(["No payments this month"]);
  });
});
