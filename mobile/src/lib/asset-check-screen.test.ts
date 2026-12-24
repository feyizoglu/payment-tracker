import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { act, createElement } from "react";
import type { Asset } from "@ptracker/shared/types";

type Form = { onSubmit: () => Promise<void>; error?: string | null; disabled?: boolean; busy?: boolean; loading?: boolean };
type FieldProps = { accessibilityLabel: string; value: string; invalid?: boolean; onChangeText: (v: string) => void };
type Banner = { onRetry?: () => void };

const state = vi.hoisted(() => ({
  form: null as unknown,
  fields: new Map<string, unknown>(),
  banners: [] as unknown[],
  back: vi.fn(),
  get: vi.fn(),
  patch: vi.fn(),
}));

vi.mock("react-native", async () => {
  const { Fragment, createElement: h } = await import("react");
  return { Text: () => null, View: ({ children }: { children?: unknown }) => h(Fragment, null, children as never) };
});
vi.mock("expo-router", () => ({ router: { back: state.back } }));
vi.mock("@ptracker/shared/i18n", async (load) => {
  const actual = await load<typeof import("@ptracker/shared/i18n")>();
  const t = actual.translationsFor("en");
  return { ...actual, useLang: () => ({ t }) };
});
vi.mock("@/lib/auth-context", () => {
  const auth = { api: { get: state.get, patch: state.patch }, user: { id: "u1" } };
  return { useAuth: () => auth };
});
vi.mock("@/components/ui/form-screen", async () => {
  const { Fragment, createElement: h } = await import("react");
  return {
    FormScreen: (props: Form & { children?: unknown }) => {
      state.form = props;
      state.fields.clear();
      state.banners = [];
      return h(Fragment, null, props.children as never);
    },
  };
});
vi.mock("@/components/ui/error-banner", () => ({ ErrorBanner: (props: unknown) => (state.banners.push(props), null) }));
vi.mock("@/components/ui/text-field", () => ({
  TextField: (props: FieldProps) => (state.fields.set(props.accessibilityLabel, props), null),
}));

import { ApiError } from "@/lib/api";
import AssetCheckScreen from "@/app/asset-check";

const { createRoot } = createRequire(import.meta.url)("react-dom/client") as {
  createRoot: (c: unknown) => { render(node: unknown): void; unmount(): void };
};
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const asset = (over: Partial<Asset>): Asset => ({
  id: "a1", user_id: "u1", team_id: null, bank_name: "Vault", currency: "TRY", amount: 1500, created_at: "", checked_at: null, ...over,
});
const LIRA = "Vault, Turkish Lira";
const GOLD = "Safe, Gram Gold";
let root: ReturnType<typeof createRoot>;

const form = () => state.form as Form;
const field = (name: string) => state.fields.get(name) as FieldProps;
const type = (name: string, text: string) => act(async () => field(name).onChangeText(text));
const submit = () => act(async () => form().onSubmit());

async function mount() {
  const noop = { addEventListener: () => undefined, removeEventListener: () => undefined };
  root = createRoot({ nodeType: 1, nodeName: "DIV", tagName: "DIV", ownerDocument: { nodeType: 9, ...noop }, ...noop });
  await act(async () => root.render(createElement(AssetCheckScreen)));
}

beforeEach(() => {
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
  vi.clearAllMocks();
  state.get.mockResolvedValue([asset({}), asset({ id: "a2", bank_name: "Safe", currency: "GRAM_ALTIN", amount: 12.345 }), asset({ id: "a3", user_id: "u2", bank_name: "Hers" })]);
  state.patch.mockResolvedValue(undefined);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

describe("AssetCheckScreen", () => {
  it("lists only my own assets", async () => {
    await mount();
    expect([...state.fields.keys()]).toEqual([LIRA, GOLD]);
    expect(field(GOLD).value).toBe("12.3450");
  });

  it("saves every row, with an amount only where one was typed, and closes", async () => {
    await mount();
    await type(LIRA, "2.750,5");
    await submit();
    expect(state.patch).toHaveBeenCalledWith("/api/assets", { items: [{ id: "a1", amount: 2750.5 }, { id: "a2" }] });
    expect(state.back).toHaveBeenCalledTimes(1);
  });

  it("marks the row it cannot read and sends nothing", async () => {
    await mount();
    await type(GOLD, "");
    await submit();
    expect(state.patch).not.toHaveBeenCalled();
    expect(form().error).toBe("Enter an amount, 0 or more");
    expect([field(LIRA).invalid, field(GOLD).invalid]).toEqual([false, true]);
    await type(GOLD, "3");
    expect(field(GOLD).invalid).toBe(false);
  });

  it("loads the list again when it changed, and keeps what was typed", async () => {
    await mount();
    await type(LIRA, "9");
    state.patch.mockRejectedValue(new ApiError(409, "The asset list has changed"));
    state.get.mockResolvedValue([asset({})]);
    await submit();
    expect(form().error).toBe("The list has changed, so nothing was saved. Check it and save again.");
    expect([...state.fields.keys()]).toEqual([LIRA]);
    expect(field(LIRA).value).toBe("9");
    expect(state.back).not.toHaveBeenCalled();
  });

  it("stays open with the typed amounts when the save fails", async () => {
    await mount();
    await type(LIRA, "9");
    state.patch.mockRejectedValue(new Error("Network request failed"));
    await submit();
    expect(form()).toMatchObject({ error: "Network request failed", busy: false });
    expect(field(LIRA).value).toBe("9");
  });

  it("sends one request for a double tap", async () => {
    await mount();
    const { onSubmit } = form();
    await act(async () => {
      await Promise.all([onSubmit(), onSubmit()]);
    });
    expect(state.patch).toHaveBeenCalledTimes(1);
  });

  it("offers another try when the list does not load", async () => {
    state.get.mockRejectedValueOnce(new Error("offline"));
    await mount();
    expect(form()).toMatchObject({ disabled: true, loading: false });
    await act(async () => (state.banners[0] as Banner).onRetry?.());
    expect(state.fields.size).toBe(2);
    expect(form().disabled).toBe(false);
  });
});
