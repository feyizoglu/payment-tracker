import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { act, createElement } from "react";
import type { Payment } from "@ptracker/shared/types";

const state = vi.hoisted(() => ({
  list: [] as unknown[],
  patch: vi.fn(async (_url: string, _body: unknown) => undefined),
  form: null as null | { onSubmit: () => void },
  fields: {} as Record<string, { value: string; onChangeText: (v: string) => void }>,
}));

vi.mock("react-native", () => ({ Alert: { alert: vi.fn() } }));
vi.mock("expo-router", () => ({ router: { back: vi.fn() }, useLocalSearchParams: () => ({ id: "p1" }) }));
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
vi.mock("@/components/ui/text-field", () => ({ TextField: () => null }));
vi.mock("@/components/ui/danger-link", () => ({ DangerLink: () => null }));
vi.mock("@/components/ui/select-field", () => ({
  SelectField: (props: { label: string; value: string; onChange: (v: string) => void }) => {
    state.fields[props.label] = { value: props.value, onChangeText: props.onChange };
    return null;
  },
}));

import EditPaymentScreen from "@/app/payment/[id]";

interface Root {
  render(node: unknown): void;
  unmount(): void;
}
const { createRoot } = createRequire(import.meta.url)("react-dom/client") as {
  createRoot: (container: unknown) => Root;
};

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const BANK = "Bank (optional)";
const loan: Payment = {
  id: "p1", team_id: null, user_id: "u1", name: "Loan", amount: 1200, currency: "TRY", bank: "teb",
  start_date: "2026-01-15", day_of_month: 15, total_installments: 3, paid_installments: 1, created_at: "",
};
let root: Root | null = null;

function container() {
  const listeners = { addEventListener: () => undefined, removeEventListener: () => undefined };
  return { nodeType: 1, nodeName: "DIV", tagName: "DIV", ownerDocument: { nodeType: 9, ...listeners }, ...listeners };
}

async function render() {
  root = createRoot(container());
  await act(async () => root?.render(createElement(EditPaymentScreen)));
}

beforeEach(() => {
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
  state.list = [loan];
  state.fields = {};
  state.patch.mockClear();
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.unstubAllGlobals();
});

describe("Edit payment screen", () => {
  it("saves another bank", async () => {
    await render();
    expect(state.fields[BANK].value).toBe("teb");
    await act(async () => state.fields[BANK].onChangeText("ziraat"));
    await act(async () => state.form!.onSubmit());
    expect(state.patch).toHaveBeenCalledWith("/api/payments/p1", expect.objectContaining({ bank: "ziraat" }));
  });
});
