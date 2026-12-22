import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRequire } from "node:module";
import { act, createElement } from "react";
import type { PaidSummary as Summary } from "@ptracker/shared/month-view";
import type { Payment } from "@ptracker/shared/types";

const state = vi.hoisted(() => ({
  texts: [] as unknown[],
  payments: [] as unknown[],
  pills: null as null | { value: string | null; onChange: (v: string) => void },
  summary: null as null | { label: string; summary: unknown; showMissing?: boolean },
  dates: {} as Record<string, { value: string; onChange: (v: string) => void }>,
}));

vi.mock("react-native", async () => {
  const { Fragment, createElement: h } = await import("react");
  const pass = ({ children }: { children?: unknown }) => h(Fragment, null, children as never);
  return {
    ActivityIndicator: () => null,
    RefreshControl: () => null,
    ScrollView: pass,
    Text: ({ children }: { children?: unknown }) => {
      state.texts.push(children);
      return null;
    },
    View: pass,
  };
});
vi.mock("expo-router", async () => {
  const { useEffect } = await import("react");
  return { useFocusEffect: (cb: () => void) => useEffect(() => cb(), [cb]) };
});
vi.mock("@ptracker/shared/i18n", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ptracker/shared/i18n")>();
  const t = actual.translationsFor("en");
  return { ...actual, useLang: () => ({ lang: "en", t }) };
});
vi.mock("@/lib/auth-context", () => {
  const api = { get: async (url: string) => (url.startsWith("/api/payments") ? state.payments : []) };
  return { useAuth: () => ({ api }) };
});
vi.mock("@/components/report-row", () => ({ ReportRow: () => null }));
vi.mock("@/components/ui/error-banner", () => ({ ErrorBanner: () => null }));
vi.mock("@/components/ui/screen-header", () => ({ ScreenHeader: () => null }));
vi.mock("@/components/tab-screen", async () => {
  const { Fragment, createElement: h } = await import("react");
  return { TabScreen: ({ children }: { children?: unknown }) => h(Fragment, null, children as never) };
});
vi.mock("@/components/ui/pills", () => ({
  Pills: (props: NonNullable<typeof state.pills>) => {
    state.pills = props;
    return null;
  },
}));
vi.mock("@/components/ui/paid-summary", () => ({
  PaidSummary: (props: NonNullable<typeof state.summary>) => {
    state.summary = props;
    return null;
  },
}));
vi.mock("@/components/ui/date-field", () => ({
  DateField: (props: { label: string; value: string; onChange: (v: string) => void }) => {
    state.dates[props.label] = props;
    return null;
  },
}));

import Reports from "@/app/(app)/reports";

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

async function render() {
  if (!root) root = createRoot(container());
  await act(async () => root?.render(createElement(Reports)));
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  });
}

async function rerender(change: () => void) {
  state.texts = [];
  await act(async () => change());
}

const payment = (over: Partial<Payment>): Payment => ({
  id: "p-1", team_id: null, user_id: "u1", name: "Loan", amount: 2501, currency: "TRY",
  start_date: "2026-03-15", day_of_month: 15, total_installments: 2, paid_installments: 0, created_at: "",
  ...over,
});

beforeEach(() => {
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 2, 10, 12));
  state.texts = [];
  state.payments = [];
  state.pills = null;
  state.summary = null;
  state.dates = {};
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Reports preset pills", () => {
  it("clears the chosen preset when the start date is edited by hand", async () => {
    await render();
    expect(state.pills!.value).toBe("month");
    await act(async () => state.dates["Start Date"].onChange("2026-03-05"));
    expect(state.pills!.value).toBeNull();
  });
});

describe("Reports month groups", () => {
  beforeEach(() => {
    state.payments = [
      payment({}),
      payment({ id: "p-2", name: "Cloud", amount: 10, currency: "USD", start_date: "2026-03-20", day_of_month: 20, total_installments: 1 }),
    ];
  });

  it("shows one card per month with its title and sum", async () => {
    await render();
    await rerender(() => state.pills!.onChange("quarter"));
    expect(state.texts).toEqual(["March 2026", "₺1,250.50 + $10.00", "April 2026", "₺1,250.50"]);
  });

  it("hands the range's summary to PaidSummary with the missing count on", async () => {
    await render();
    await act(async () => state.pills!.onChange("quarter"));
    const expected: Summary = { currency: "TRY", left: 2501, paid: 0, due: 2501, ratio: 0, otherLeft: { USD: 10 }, otherPaid: {}, otherDue: { USD: 10 }, missing: 0 };
    expect(state.summary).toEqual({ label: "Left in this range", summary: expected, showMissing: true });
  });
});

describe("Reports empty range", () => {
  it("says the range has no payments", async () => {
    await render();
    expect(state.texts).toContain("No payments in this range");
  });

  it("drops the empty text once the range has payments", async () => {
    state.payments = [payment({})];
    await render();
    expect(state.texts).not.toContain("No payments in this range");
    expect(state.texts).toContain("March 2026");
  });
});
