import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { act, createElement } from "react";
import type { RecurringPayment } from "@ptracker/shared/types";

const state = vi.hoisted(() => ({
  params: {} as { id: string; period?: string },
  list: [] as unknown[],
  patch: vi.fn(async (_url: string, _body: unknown) => undefined),
  form: null as null | { onSubmit: () => void },
  fields: {} as Record<string, { value: string; hint?: string; onChangeText: (v: string) => void }>,
}));

vi.mock("react-native", () => ({ Alert: { alert: vi.fn() } }));
vi.mock("expo-router", () => ({ router: { back: vi.fn() }, useLocalSearchParams: () => state.params }));
vi.mock("@ptracker/shared/i18n", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ptracker/shared/i18n")>();
  const t = actual.translationsFor("en");
  return { ...actual, useLang: () => ({ lang: "en", t }) };
});
vi.mock("@/lib/auth-context", () => {
  const auth = { api: { get: async () => state.list, patch: state.patch } };
  return { useAuth: () => auth };
});
vi.mock("@/components/ui/form-screen", async () => {
  const { Fragment, createElement: h } = await import("react");
  return {
    FormScreen: (props: { onSubmit: () => void; children?: unknown }) => {
      state.form = props;
      return h(Fragment, null, props.children as never);
    },
  };
});
vi.mock("@/components/ui/text-field", () => ({
  TextField: (props: { label: string; value: string; onChangeText: (v: string) => void }) => {
    state.fields[props.label] = props;
    return null;
  },
}));
vi.mock("@/components/ui/danger-link", () => ({ DangerLink: () => null }));
vi.mock("@/components/ui/month-field", () => ({ MonthField: () => null }));
vi.mock("@/components/ui/select-field", () => ({
  SelectField: (props: { label: string; value: string; onChange: (v: string) => void }) => {
    state.fields[props.label] = { value: props.value, onChangeText: props.onChange };
    return null;
  },
}));

import EditRecurringScreen from "@/app/recurring/[id]";

interface Root {
  render(node: unknown): void;
  unmount(): void;
}
const { createRoot } = createRequire(import.meta.url)("react-dom/client") as {
  createRoot: (container: unknown) => Root;
};

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DAY = "Day of month";
const rent: RecurringPayment = {
  id: "r1", team_id: null, user_id: "u1", name: "Rent", currency: "TRY", day_of_month: 5,
  day_changes: [{ from: "2027-01-01", day: 10 }], start_month: "2026-01-01", end_month: null, created_at: "",
};
let root: Root | null = null;

function container() {
  const listeners = { addEventListener: () => undefined, removeEventListener: () => undefined };
  return { nodeType: 1, nodeName: "DIV", tagName: "DIV", ownerDocument: { nodeType: 9, ...listeners }, ...listeners };
}

async function render(period?: string) {
  state.params = { id: "r1", period };
  root = createRoot(container());
  await act(async () => root?.render(createElement(EditRecurringScreen)));
}

beforeEach(() => {
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 23));
  state.list = [rent];
  state.fields = {};
  state.patch.mockClear();
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Edit reminder screen", () => {
  it("saves another bank", async () => {
    state.list = [{ ...rent, bank: "teb" }];
    await render();
    expect(state.fields["Bank (optional)"].value).toBe("teb");
    await act(async () => state.fields["Bank (optional)"].onChangeText("ziraat"));
    await act(async () => state.form!.onSubmit());
    expect(state.patch).toHaveBeenCalledWith("/api/recurring/r1", expect.objectContaining({ bank: "ziraat" }));
  });

  it("changes the monthly amount from the month it came from", async () => {
    state.list = [{ ...rent, amount_changes: [{ from: "2026-01-01", amount: 1000, currency: "TRY" }] }];
    await render("2027-01-01");
    expect(state.fields["Monthly amount (optional)"].value).toBe("1000");
    expect(state.fields["Monthly amount (optional)"].hint).toContain("counts from January 2027");
    await act(async () => state.fields["Monthly amount (optional)"].onChangeText("1.200"));
    await act(async () => state.form!.onSubmit());
    expect(state.patch).toHaveBeenCalledWith("/api/recurring/r1", expect.objectContaining({ amount: 1200, amount_from: "2027-01-01" }));
  });

  it("opens on this month's day when no month is given", async () => {
    await render();
    expect(state.fields[DAY].value).toBe("5");
  });

  it("opens on the day of the month it came from, and takes a coming change back", async () => {
    await render("2027-01-01");
    expect(state.fields[DAY].value).toBe("10");
    await act(async () => state.fields[DAY].onChangeText("5"));
    await act(async () => state.form!.onSubmit());
    expect(state.patch).toHaveBeenCalledWith("/api/recurring/r1", expect.objectContaining({ day_of_month: 5, day_changes: [] }));
  });
});
