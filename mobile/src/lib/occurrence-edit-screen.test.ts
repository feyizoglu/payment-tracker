import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRequire } from "node:module";
import { act, createElement } from "react";
import type { Payment } from "@ptracker/shared/types";

const state = vi.hoisted(() => ({
  draft: {} as Record<string, string>,
  form: null as null | { onSubmit: () => void },
  date: null as null | { value: string; onChange: (v: string) => void },
  lines: null as null | { lines: { currency: string; amount: string }[]; onChange: (v: { currency: string; amount: string }[]) => void },
  scope: null as null | { value: string; onChange: (v: string) => void },
  put: vi.fn(async (_url: string, _body: unknown) => undefined),
  payments: [] as unknown[],
  recurrings: [] as unknown[],
}));

vi.mock("react-native", async () => {
  const { Fragment, createElement: h } = await import("react");
  const pass = ({ children }: { children?: unknown }) => h(Fragment, null, children as never);
  return { Pressable: pass, Text: () => null, View: pass };
});
vi.mock("expo-router", () => ({
  router: { back: vi.fn() },
  useLocalSearchParams: () => ({ kind: "installment", sourceId: "p1", installmentIndex: "2", period: "", dueDate: "2026-08-10", ...state.draft }),
}));
vi.mock("@ptracker/shared/i18n", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ptracker/shared/i18n")>();
  const t = actual.translationsFor("en");
  return { ...actual, useLang: () => ({ lang: "en", t }) };
});
vi.mock("@/lib/auth-context", () => {
  const auth = {
    api: {
      get: async (url: string) => (url.startsWith("/api/payments") ? state.payments : state.recurrings),
      put: state.put,
    },
    user: { id: "u1" },
  };
  return { useAuth: () => auth };
});
vi.mock("@/components/ui/form-screen", async () => {
  const { Fragment, createElement: h } = await import("react");
  return {
    FormScreen: (props: { onSubmit: () => void; footer: unknown; children?: unknown }) => {
      state.form = props;
      return h(Fragment, null, props.footer as never, props.children as never);
    },
  };
});
vi.mock("@/components/ui/date-field", () => ({
  DateField: (props: NonNullable<typeof state.date>) => {
    state.date = props;
    return null;
  },
}));
vi.mock("@/components/ui/amount-lines", () => ({
  AmountLines: (props: NonNullable<typeof state.lines>) => {
    state.lines = props;
    return null;
  },
}));
vi.mock("@/components/ui/radio-group", () => ({
  RadioGroup: (props: NonNullable<typeof state.scope>) => {
    state.scope = props;
    return null;
  },
}));
vi.mock("@/components/ui/select-field", () => ({}));

import OccurrenceEditScreen from "@/app/occurrence-edit";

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

const plan: Payment = {
  id: "p1",
  team_id: null,
  user_id: "u1",
  name: "Laptop",
  amount: 1200,
  currency: "TRY",
  start_date: "2026-06-10",
  day_of_month: 10,
  total_installments: 12,
  paid_installments: 0,
  created_at: "",
};

beforeEach(() => {
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
  state.form = null;
  state.date = null;
  state.lines = null;
  state.scope = null;
  state.put.mockClear();
  state.payments = [plan];
  state.recurrings = [];
  state.draft = {};
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.unstubAllGlobals();
});

describe("OccurrenceEditScreen submit", () => {
  it("keeps the plan's share when only the date of an instalment without its own amount changes", async () => {
    root = createRoot(container());
    await act(async () => root?.render(createElement(OccurrenceEditScreen)));
    expect(state.date?.value).toBe("2026-08-10");
    expect(state.lines?.lines).toEqual([{ currency: "TRY", amount: "100" }]);
    await act(async () => state.date!.onChange("2026-08-20"));
    await act(async () => state.form!.onSubmit());
    expect(state.put).toHaveBeenCalledWith("/api/payments/p1/override", {
      installment_index: 2,
      due_date: "2026-08-20",
      amounts: [],
    });
  });

  it("opens on what was typed in the short form", async () => {
    state.draft = { date: "2026-08-20", amount: "90" };
    root = createRoot(container());
    await act(async () => root?.render(createElement(OccurrenceEditScreen)));
    expect(state.date?.value).toBe("2026-08-20");
    expect(state.lines?.lines).toEqual([{ currency: "TRY", amount: "90" }]);
    await act(async () => state.form!.onSubmit());
    expect(state.put).toHaveBeenCalledWith("/api/payments/p1/override", {
      installment_index: 2,
      due_date: "2026-08-20",
      amounts: [{ currency: "TRY", amount: 90 }],
    });
  });

  it("keeps the choice to move the following ones too", async () => {
    state.draft = { date: "2026-08-20", scope: "forward" };
    root = createRoot(container());
    await act(async () => root?.render(createElement(OccurrenceEditScreen)));
    await act(async () => state.form!.onSubmit());
    expect(state.put).toHaveBeenCalledWith("/api/payments/p1/day-forward", { from_installment_index: 2, day: 20, amounts: [] });
  });

  it("opens a reminder whose date moved to another month after the notification was sent", async () => {
    const entry = { id: "e1", recurring_id: "r1", period: "2027-01-01", amount: 900, is_paid: false, paid_at: null, due_date: "2027-02-02", created_at: "" };
    state.recurrings = [
      { id: "r1", team_id: null, user_id: "u1", name: "Axess", currency: "TRY", day_of_month: 30, start_month: "2026-01-01", end_month: null, created_at: "", entries: [entry] },
    ];
    state.draft = { kind: "recurring", sourceId: "r1", installmentIndex: "", period: "2027-01-01", dueDate: "2027-01-30" };
    root = createRoot(container());
    await act(async () => root?.render(createElement(OccurrenceEditScreen)));
    expect(state.date?.value).toBe("2027-02-02");
    expect(state.lines?.lines).toEqual([{ currency: "TRY", amount: "900" }]);
  });

  it("asks about the later months once the monthly amount is changed, and sends it from this month on", async () => {
    state.recurrings = [
      { id: "r1", team_id: null, user_id: "u1", name: "Dues", currency: "TRY", day_of_month: 1, start_month: "2026-01-01", end_month: null, created_at: "", amount_changes: [{ from: "2026-01-01", amount: 1000, currency: "TRY" }], entries: [] },
    ];
    state.draft = { kind: "recurring", sourceId: "r1", installmentIndex: "", period: "2027-01-01", dueDate: "2027-01-01" };
    root = createRoot(container());
    await act(async () => root?.render(createElement(OccurrenceEditScreen)));
    expect(state.lines?.lines).toEqual([{ currency: "TRY", amount: "1000" }]);
    expect(state.scope).toBeNull();
    await act(async () => state.lines!.onChange([{ currency: "TRY", amount: "1200" }]));
    expect(state.scope).toMatchObject({ value: "one" });
    await act(async () => state.scope!.onChange("forward"));
    await act(async () => state.form!.onSubmit());
    expect(state.put).toHaveBeenCalledWith("/api/recurring/r1/day-forward", { period: "2027-01-01", amount: 1200, amount_currency: "TRY" });
  });

  it("does not store the date when only the amount changes", async () => {
    root = createRoot(container());
    await act(async () => root?.render(createElement(OccurrenceEditScreen)));
    await act(async () => state.lines!.onChange([{ currency: "TRY", amount: "90" }]));
    await act(async () => state.form!.onSubmit());
    expect(state.put).toHaveBeenCalledWith("/api/payments/p1/override", {
      installment_index: 2,
      due_date: null,
      amounts: [{ currency: "TRY", amount: 90 }],
    });
  });
});
