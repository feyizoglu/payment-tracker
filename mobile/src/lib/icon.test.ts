import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRequire } from "node:module";
import { act, createElement } from "react";

const state = vi.hoisted(() => ({ scheme: "light", tint: "" }));

vi.mock("react-native", () => ({ useColorScheme: () => state.scheme }));
vi.mock("expo-symbols", () => ({
  SymbolView: ({ tintColor }: { tintColor: string }) => {
    state.tint = tintColor;
    return null;
  },
}));

import { Icon } from "@/components/ui/icon";
import { DarkIcons } from "@/lib/dark-icons";

interface Root {
  render(node: unknown): void;
  unmount(): void;
}
const { createRoot } = createRequire(import.meta.url)("react-dom/client") as { createRoot: (c: unknown) => Root };
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function tint(scheme: string, onGameScreen: boolean) {
  state.scheme = scheme;
  const noop = { addEventListener: () => undefined, removeEventListener: () => undefined };
  const root = createRoot({ nodeType: 1, nodeName: "DIV", tagName: "DIV", ownerDocument: { nodeType: 9, ...noop }, ...noop });
  await act(async () => root.render(createElement(DarkIcons.Provider, { value: onGameScreen }, createElement(Icon, { name: "down" }))));
  await act(async () => root.unmount());
  return state.tint;
}

beforeEach(() => {
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Icon tint", () => {
  it("follows the app theme", async () => {
    expect(await tint("light", false)).toBe("#4B5563");
    expect(await tint("dark", false)).toBe("#D1D5DB");
  });

  it("is light on a game screen even in the light theme", async () => {
    expect(await tint("light", true)).toBe("#D1D5DB");
  });
});
