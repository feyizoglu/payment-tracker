import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { act, createElement } from "react";

type Select = { label: string; onChange: (v: string) => void; options: { label: string }[] };
const state = vi.hoisted(() => ({ params: {} as Record<string, string>, selects: new Map<string, unknown>() }));

vi.mock("expo-router", () => ({ router: { back: vi.fn() }, useLocalSearchParams: () => state.params }));
vi.mock("@ptracker/shared/i18n", async (load) => {
  const actual = await load<typeof import("@ptracker/shared/i18n")>();
  const t = actual.translationsFor("en");
  return { ...actual, useLang: () => ({ t }) };
});
vi.mock("@/lib/auth-context", () => {
  const members = [
    { user_id: "u1", role: "owner" },
    { user_id: "u2", role: "member", user: { name: "Hers" } },
  ];
  const auth = { api: { get: async () => [{ id: "t1", name: "Home", members }] }, user: { id: "u1" } };
  return { useAuth: () => auth };
});
vi.mock("@/components/ui/form-screen", async () => {
  const { Fragment, createElement: h } = await import("react");
  return { FormScreen: ({ children }: { children?: unknown }) => (state.selects.clear(), h(Fragment, null, children as never)) };
});
vi.mock("@/components/ui/segmented-toggle", () => ({ SegmentedToggle: () => null }));
vi.mock("@/components/ui/text-field", () => ({ TextField: () => null }));
vi.mock("@/components/ui/select-field", () => ({ SelectField: (props: Select) => (state.selects.set(props.label, props), null) }));

import AssetFormScreen from "@/app/asset-form";

const { createRoot } = createRequire(import.meta.url)("react-dom/client") as {
  createRoot: (c: unknown) => { render(node: unknown): void; unmount(): void };
};
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot>;

async function pickTeam() {
  const noop = { addEventListener: () => undefined, removeEventListener: () => undefined };
  root = createRoot({ nodeType: 1, nodeName: "DIV", tagName: "DIV", ownerDocument: { nodeType: 9, ...noop }, ...noop });
  await act(async () => root.render(createElement(AssetFormScreen)));
  const team = [...state.selects.values()].find((s) => (s as Select).options.some((o) => o.label === "Home")) as Select;
  await act(async () => team.onChange("t1"));
}
const offersHer = () => [...state.selects.values()].some((s) => (s as Select).options.some((o) => o.label === "Hers"));

beforeEach(() => {
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
  state.selects.clear();
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

describe("AssetFormScreen", () => {
  it("lets a team owner add an asset for a member", async () => {
    state.params = {};
    await pickTeam();
    expect(offersHer()).toBe(true);
  });

  it("adds only own assets when opened from the amounts screen, which lists no others", async () => {
    state.params = { own: "1" };
    await pickTeam();
    expect(offersHer()).toBe(false);
  });
});
