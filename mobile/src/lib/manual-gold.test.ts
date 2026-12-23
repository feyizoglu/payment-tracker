import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { act, createElement } from "react";
import type { ExchangeRates } from "@ptracker/shared/types";

type Form = { onSubmit: () => Promise<void>; error: string | null };
const state = vi.hoisted(() => ({ form: null as unknown, fields: [] as { onChangeText: (v: string) => void }[], save: vi.fn(), back: vi.fn() }));
const rates: ExchangeRates = {
  USD: 1, TRY: 0.025, EUR: 1.2, GBP: 1.3, BILEZIK: 0, GRAM_ALTIN: 0, CEYREK_ALTIN: 0, YARIM_ALTIN: 0, TAM_ALTIN: 0,
  fetchedAt: "2026-12-01T10:00:00.000Z", goldError: "Gold price unavailable",
};

vi.mock("react-native", () => ({ Text: () => null }));
vi.mock("expo-router", () => ({ router: { back: state.back } }));
vi.mock("@ptracker/shared/i18n", async (load) => {
  const actual = await load<typeof import("@ptracker/shared/i18n")>();
  return { ...actual, useLang: () => ({ t: actual.translationsFor("en") }) };
});
vi.mock("@/lib/economy-storage", () => ({ getCachedRates: async () => rates, setCachedRates: state.save }));
vi.mock("@/components/ui/form-screen", async () => {
  const { Fragment, createElement: h } = await import("react");
  return {
    FormScreen: (props: Form & { children?: unknown }) => {
      state.form = props;
      state.fields = [];
      return h(Fragment, null, props.children as never);
    },
  };
});
vi.mock("@/components/ui/text-field", () => ({
  TextField: (props: { onChangeText: (v: string) => void }) => {
    state.fields.push(props);
    return null;
  },
}));

import ManualGoldScreen from "@/app/manual-gold";

interface Root {
  render(node: unknown): void;
  unmount(): void;
}
const { createRoot } = createRequire(import.meta.url)("react-dom/client") as { createRoot: (c: unknown) => Root };
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
const noop = { addEventListener: () => undefined, removeEventListener: () => undefined };
const container = { nodeType: 1, nodeName: "DIV", tagName: "DIV", ownerDocument: { nodeType: 9, ...noop }, ...noop };
const form = () => state.form as Form;

beforeEach(async () => {
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
  vi.clearAllMocks();
  root = createRoot(container);
  await act(async () => root.render(createElement(ManualGoldScreen)));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

describe("ManualGoldScreen", () => {
  it("stays open with a message when a price cannot be read", async () => {
    await act(async () => state.fields[0].onChangeText("6500 TL"));
    await act(async () => form().onSubmit());
    expect(state.save).not.toHaveBeenCalled();
    expect(state.back).not.toHaveBeenCalled();
    expect(form().error).toBe("Amount must be greater than 0");
  });

  it("saves the typed prices as rates and closes", async () => {
    await act(async () => state.fields[0].onChangeText("6.500"));
    await act(async () => form().onSubmit());
    expect(state.save).toHaveBeenCalledWith(expect.objectContaining({ goldError: null }));
    expect(state.back).toHaveBeenCalledTimes(1);
  });
});
