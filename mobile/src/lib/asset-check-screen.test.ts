import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { act, createElement } from "react";
import type { Asset } from "@ptracker/shared/types";

type Form = { onSubmit: () => Promise<void>; disabled?: boolean; busy?: boolean; loading?: boolean };
type FieldProps = { label?: string; accessibilityLabel: string; value: string; error?: string; hint?: string; onChangeText: (v: string) => void };
type Answer = { resolve: (list: Asset[]) => void; reject: (e: Error) => void };
type Banner = { message: string; onRetry?: () => void };

const state = vi.hoisted(() => ({
  form: null as unknown,
  fields: new Map<string, unknown>(),
  banners: [] as unknown[],
  back: vi.fn(),
  push: vi.fn(),
  add: null as unknown,
  focus: null as unknown,
  replace: vi.fn(),
  canGoBack: true,
  get: vi.fn(),
  patch: vi.fn(),
  user: { id: "u1" } as { id: string } | null,
  focused: true,
  gates: 0,
  texts: [] as unknown[],
}));

vi.mock("react-native", async () => {
  const { Fragment, createElement: h } = await import("react");
  return { Pressable: (props: unknown) => ((state.add = props), null), Text: ({ children }: { children?: unknown }) => (state.texts.push(children), null), View: ({ children }: { children?: unknown }) => h(Fragment, null, children as never) };
});
vi.mock("expo-router", async () => {
  const { useEffect } = await import("react");
  const useFocusEffect = (effect: () => void) => {
    state.focus = effect;
    useEffect(effect, [effect]);
  };
  return { useFocusEffect, router: { push: state.push, back: state.back, replace: state.replace, canGoBack: () => state.canGoBack }, useNavigation: () => ({ isFocused: () => state.focused }) };
});
vi.mock("@ptracker/shared/i18n", async (load) => {
  const actual = await load<typeof import("@ptracker/shared/i18n")>();
  const t = actual.translationsFor("en");
  return { ...actual, useLang: () => ({ t }) };
});
vi.mock("@/lib/auth-context", () => {
  const api = { get: state.get, patch: state.patch };
  return { useAuth: () => ({ api, user: state.user }) };
});
vi.mock("@/components/lock/economy-gate", async () => {
  const { Fragment, createElement: h } = await import("react");
  return { EconomyGate: ({ children }: { children?: unknown }) => (state.gates++, h(Fragment, null, children as never)) };
});
vi.mock("@/components/ui/form-screen", async () => {
  const { Fragment, createElement: h } = await import("react");
  return {
    FormScreen: (props: Form & { children?: unknown; footer?: unknown }) => {
      state.form = props;
      state.fields.clear();
      state.banners = [];
      return h(Fragment, null, props.children as never, props.footer as never);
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
const messages = () => (state.banners as Banner[]).map((b) => b.message);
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
  state.user = { id: "u1" };
  state.focused = true;
  state.canGoBack = true;
  state.gates = 0;
  state.texts = [];
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

describe("AssetCheckScreen", () => {
  it("is behind the Economy PIN", async () => {
    await mount();
    expect(state.gates).toBeGreaterThan(0);
  });

  it("asks who the person is when the profile did not load at launch, instead of claiming there are no assets", async () => {
    state.user = null;
    const list = await state.get();
    state.get.mockImplementation(async (path: string) => (path === "/api/users/me" ? { id: "u1" } : list));
    await mount();
    expect([...state.fields.keys()]).toEqual([LIRA, GOLD]);
  });

  it("does not close the screen the person moved to while the save was running", async () => {
    await mount();
    await type(LIRA, "9");
    state.focused = false;
    state.get.mockResolvedValue([asset({ amount: 9, checked_at: new Date().toISOString() })]);
    await submit();
    expect(state.patch).toHaveBeenCalledTimes(1);
    expect(state.back).not.toHaveBeenCalled();
    // Coming back shows the saved list, and the next save sends no old text.
    expect(form().busy).toBe(false);
    expect(field(LIRA)).toMatchObject({ value: "9", hint: "Updated today" });
    state.focused = true;
    await submit();
    expect(state.patch).toHaveBeenLastCalledWith("/api/assets", { items: [{ id: "a1" }] });
  });

  it("goes to the Economy tab when a link opened it with nothing behind it", async () => {
    await mount();
    state.canGoBack = false;
    await submit();
    expect(state.back).not.toHaveBeenCalled();
    expect(state.replace).toHaveBeenCalledWith("/economy");
  });

  it("says so when the person has no assets", async () => {
    state.get.mockResolvedValue([asset({ user_id: "u2" })]);
    await mount();
    expect(state.texts).toContain("No assets yet");
    expect(state.add).toMatchObject({ disabled: false });
    expect(form().disabled).toBe(true);
  });

  it("names the unit of gold", async () => {
    await mount();
    expect([field(LIRA).label, field(GOLD).label]).toEqual(["Turkish Lira", "Gram Gold (gr)"]);
  });

  it("shows when an amount was last updated", async () => {
    state.get.mockResolvedValue([asset({ checked_at: new Date().toISOString() })]);
    await mount();
    expect(field(LIRA).hint).toBe("Updated today");
  });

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
    expect(messages()).toEqual(["Enter an amount, 0 or more"]);
    expect([field(LIRA).error, field(GOLD).error]).toEqual([undefined, "Enter an amount, 0 or more"]);
    await type(GOLD, "3");
    expect(field(GOLD).error).toBeUndefined();
  });

  it("loads the list again when it changed, and keeps what was typed", async () => {
    await mount();
    await type(LIRA, "9");
    state.patch.mockRejectedValue(new ApiError(409, "reworded"));
    state.get.mockResolvedValue([asset({})]);
    await submit();
    expect(messages()).toEqual(["The list has changed, so nothing was saved. Check it and save again."]);
    expect([...state.fields.keys()]).toEqual([LIRA]);
    expect(field(LIRA).value).toBe("9");
    expect(state.back).not.toHaveBeenCalled();
  });

  it("stays open with the typed amounts when the save fails", async () => {
    await mount();
    await type(LIRA, "9");
    state.patch.mockRejectedValue(new Error("Network request failed"));
    await submit();
    expect(messages()).toEqual(["Network request failed"]);
    expect(form().busy).toBe(false);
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

  it("opens the add form, and coming back shows the new bank beside the amounts typed so far", async () => {
    await mount();
    await type(LIRA, "9");
    (state.add as { onPress: () => void }).onPress();
    expect(state.push).toHaveBeenCalledWith({ pathname: "/asset-form", params: { own: "1" } });
    state.get.mockResolvedValue([asset({}), asset({ id: "a9", bank_name: "Harbor", amount: 40 })]);
    await act(async () => (state.focus as () => void)());
    expect([...state.fields.keys()]).toEqual([LIRA, "Harbor, Turkish Lira"]);
    expect(field(LIRA).value).toBe("9");
  });

  it.each([
    ["list", (answer: Answer) => answer.resolve([asset({ bank_name: "Deleted" })])],
    ["failure", (answer: Answer) => answer.reject(new Error("offline"))],
  ])("ignores a late %s from before a newer load", async (_name, end) => {
    await mount();
    let slow!: Answer;
    state.get.mockReturnValueOnce(new Promise<Asset[]>((resolve, reject) => (slow = { resolve, reject })));
    await act(async () => (state.focus as () => void)());
    await act(async () => (state.focus as () => void)());
    await act(async () => end(slow));
    expect([...state.fields.keys()]).toEqual([LIRA, GOLD]);
    expect(messages()).toEqual([]);
  });

  it("does not open the add form while the amounts are being saved", async () => {
    await mount();
    expect(state.add).toMatchObject({ disabled: false });
    let finish: () => void = () => undefined;
    state.patch.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    let saved: Promise<void> | undefined;
    await act(async () => void (saved = form().onSubmit()));
    expect(state.add).toMatchObject({ disabled: true });
    await act(async () => (finish(), saved));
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
