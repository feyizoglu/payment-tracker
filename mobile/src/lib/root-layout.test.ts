import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRequire } from "node:module";
import { act, createElement } from "react";

const state = vi.hoisted(() => ({
  ready: true,
  isAuthenticated: true,
  response: null as unknown,
  gameMode: false,
  canDismiss: false,
  lockReady: true,
  fonts: [true, null] as [boolean, Error | null],
  guards: [] as { guard: boolean; names: string[] }[],
  stackInGestureRoot: [] as boolean[],
}));

const InGestureRoot = await vi.hoisted(async () => (await import("react")).createContext(false));

vi.mock("expo-router", async () => {
  const { Fragment, createElement: h, useContext } = await import("react");
  const pass = ({ children }: { children?: unknown }) => h(Fragment, null, children as never);
  const stack = ({ children }: { children?: unknown }) => {
    state.stackInGestureRoot.push(useContext(InGestureRoot));
    return h(Fragment, null, children as never);
  };
  return {
    router: {
      navigate: vi.fn(),
      replace: vi.fn(),
      dismissAll: vi.fn(),
      canDismiss: () => state.canDismiss,
    },
    Stack: Object.assign(stack, {
      Protected: ({ guard, children }: { guard: boolean; children?: unknown }) => {
        const names = (Array.isArray(children) ? children : [children]).map(
          (c) => (c as { props: { name: string } }).props.name
        );
        state.guards.push({ guard, names });
        return null;
      },
      Screen: () => null,
    }),
    ThemeProvider: pass,
    DarkTheme: {},
    DefaultTheme: {},
  };
});
vi.mock("expo-font", () => ({ useFonts: () => state.fonts }));
vi.mock("@/lib/fonts", () => ({ APP_FONTS: {} }));
vi.mock("expo-notifications", () => ({ useLastNotificationResponse: () => state.response }));
vi.mock("expo-splash-screen", () => ({ preventAutoHideAsync: vi.fn(async () => undefined) }));
vi.mock("react-native", async () => {
  const { Fragment, createElement: h } = await import("react");
  return {
    View: ({ children }: { children?: unknown }) => h(Fragment, null, children as never),
    ActivityIndicator: () => null,
    useColorScheme: () => "light",
  };
});
vi.mock("react-native-gesture-handler", async () => {
  const { createElement: h } = await import("react");
  return { GestureHandlerRootView: ({ children }: { children?: unknown }) => h(InGestureRoot.Provider, { value: true }, children as never) };
});
vi.mock("@ptracker/shared/i18n", async () => {
  const { Fragment, createElement: h } = await import("react");
  return { LanguageProvider: ({ children }: { children?: unknown }) => h(Fragment, null, children as never) };
});
vi.mock("@/components/animated-icon", () => ({ AnimatedSplashOverlay: () => null }));
vi.mock("@/lib/auth-context", async () => {
  const { Fragment, createElement: h } = await import("react");
  return {
    AuthProvider: ({ children }: { children?: unknown }) => h(Fragment, null, children as never),
    useAuth: () => ({ ready: state.ready, isAuthenticated: state.isAuthenticated }),
  };
});
vi.mock("@/lib/app-lock-context", async () => {
  const { Fragment, createElement: h } = await import("react");
  return {
    AppLockProvider: ({ children }: { children?: unknown }) => h(Fragment, null, children as never),
    useAppLock: () => ({ ready: state.lockReady, lock: { gameMode: state.gameMode } }),
  };
});
vi.mock("@/lib/language-storage", () => ({
  getStoredLanguage: vi.fn(async () => "tr"),
  setStoredLanguage: vi.fn(async () => undefined),
}));
vi.mock("@/lib/theme-storage", () => ({
  getStoredTheme: vi.fn(async () => "dark"),
  applyTheme: vi.fn(),
}));

import { router } from "expo-router";
import RootLayout from "@/app/_layout";
import { applyTheme } from "@/lib/theme-storage";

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

async function flush() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  });
}

async function render() {
  if (!root) root = createRoot(container());
  await act(async () => root?.render(createElement(RootLayout)));
  await flush();
}

function tap(identifier: string, data: Record<string, unknown>) {
  return { notification: { request: { identifier, content: { data } } } };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
  state.ready = true;
  state.isAuthenticated = true;
  state.response = null;
  state.gameMode = false;
  state.canDismiss = false;
  state.lockReady = true;
  state.fonts = [true, null];
  state.guards = [];
  state.stackInGestureRoot = [];
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.unstubAllGlobals();
});

describe("RootNavigator notification deep link", () => {
  it("opens the tapped reminder's month with the tap id", async () => {
    state.response = tap("n1", { month: "2026-03" });
    await render();
    expect(router.navigate).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith({ pathname: "/", params: { month: "2026-03", tap: "n1" } });
  });

  const card = { month: "2027-01", edit: { sourceId: "r1", period: "2027-01-01", dueDate: "2027-01-10" } };

  it("tells the Payments tab which payment a reminder asks to fill in", async () => {
    state.response = tap("e1", card);
    await render();
    expect(router.navigate).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith({ pathname: "/", params: { month: "2027-01", tap: "e1", ...card.edit } });
  });

  it("names no payment in game mode, which has no edit form, or when the reminder has none", async () => {
    state.gameMode = true;
    state.response = tap("e1", card);
    await render();
    expect(router.navigate).toHaveBeenLastCalledWith({ pathname: "/", params: { month: "2027-01", tap: "e1" } });
    state.gameMode = false;
    state.response = tap("n2", { month: "2027-01" });
    await render();
    expect(router.navigate).toHaveBeenLastCalledWith({ pathname: "/", params: { month: "2027-01", tap: "n2" } });
  });

  it("opens the My Words review for the daily words nudge", async () => {
    state.response = tap("w1", { screen: "words-review" });
    await render();
    expect(router.navigate).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith("/words/review");
  });

  it("leaves a words nudge tap alone while game mode keeps My Words closed", async () => {
    state.gameMode = true;
    state.response = tap("w1", { screen: "words-review" });
    await render();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it("opens the amounts screen through the Economy tab, so its PIN applies", async () => {
    state.response = tap("a1", { screen: "asset-check" });
    await render();
    expect(router.navigate).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith({ pathname: "/economy", params: { check: "a1" } });
  });

  it("leaves an assets reminder alone in game mode", async () => {
    state.gameMode = true;
    state.response = tap("a1", { screen: "asset-check" });
    await render();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it("holds a tap until the saved lock has loaded, then follows it", async () => {
    state.lockReady = false;
    state.response = tap("w1", { screen: "words-review" });
    await render();
    expect(router.navigate).not.toHaveBeenCalled();
    state.lockReady = true;
    await render();
    expect(router.navigate).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith("/words/review");
  });

  it("opens the Payments tab without params when the data carries no valid month", async () => {
    state.response = tap("n1", { month: "2026-13" });
    await render();
    expect(router.navigate).toHaveBeenCalledWith("/");
  });

  it("does not navigate while auth is not ready", async () => {
    state.ready = false;
    state.response = tap("n1", { month: "2026-03" });
    await render();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it("does not navigate while signed out", async () => {
    state.isAuthenticated = false;
    state.response = tap("n1", { month: "2026-03" });
    await render();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it("navigates once auth becomes ready and authenticated", async () => {
    state.ready = false;
    state.response = tap("n1", { month: "2026-03" });
    await render();
    state.ready = true;
    await render();
    expect(router.navigate).toHaveBeenCalledTimes(1);
  });
});

describe("RootNavigator handledTapRef", () => {
  it("does not replay the same tap after a sign-out and sign-in", async () => {
    state.response = tap("n1", { month: "2026-03" });
    await render();
    state.isAuthenticated = false;
    await render();
    state.isAuthenticated = true;
    await render();
    expect(router.navigate).toHaveBeenCalledTimes(1);
  });

  it("does not navigate again when the hook returns a new object for the same identifier", async () => {
    state.response = tap("n1", { month: "2026-03" });
    await render();
    state.response = tap("n1", { month: "2026-03" });
    await render();
    expect(router.navigate).toHaveBeenCalledTimes(1);
  });

  it("navigates again for a new identifier, carrying that identifier as tap", async () => {
    state.response = tap("n1", { month: "2026-03" });
    await render();
    state.response = tap("n2", { month: "2026-03" });
    await render();
    expect(router.navigate).toHaveBeenCalledTimes(2);
    expect(router.navigate).toHaveBeenLastCalledWith({ pathname: "/", params: { month: "2026-03", tap: "n2" } });
  });
});

describe("RootLayout theme", () => {
  it("applies the saved theme before the app renders", async () => {
    await render();
    expect(applyTheme).toHaveBeenCalledWith("dark");
  });
});

describe("RootLayout gestures", () => {
  it("renders the navigator inside the gesture root, which every swipe needs", async () => {
    await render();
    expect(state.stackInGestureRoot.at(-1)).toBe(true);
  });
});

describe("RootNavigator game mode exit", () => {
  it("returns to Payments with no games left underneath once game mode turns off", async () => {
    state.gameMode = true;
    state.canDismiss = true;
    await render();
    expect(router.replace).not.toHaveBeenCalled();
    state.gameMode = false;
    await render();
    expect(router.dismissAll).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith("/");
    expect(vi.mocked(router.replace).mock.invocationCallOrder[0]).toBeGreaterThan(
      vi.mocked(router.dismissAll).mock.invocationCallOrder[0]
    );
  });

  it("does not navigate when a sign-out ends game mode", async () => {
    state.gameMode = true;
    await render();
    state.isAuthenticated = false;
    state.gameMode = false;
    await render();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("does not navigate when game mode stays off", async () => {
    await render();
    await render();
    expect(router.replace).not.toHaveBeenCalled();
    expect(router.dismissAll).not.toHaveBeenCalled();
  });
});

describe("RootLayout fonts", () => {
  it("renders the app when a font fails to load", async () => {
    state.fonts = [false, new Error("font")];
    await render();
    expect(state.guards.length).toBeGreaterThan(0);
  });

  it("renders only the blank surface while the fonts load, then mounts the navigator", async () => {
    state.fonts = [false, null];
    await render();
    expect(state.guards).toEqual([]);
    state.fonts = [true, null];
    await render();
    expect(state.guards.length).toBeGreaterThan(0);
  });
});

describe("RootNavigator lockReady", () => {
  it("renders no protected screens until the stored lock is read", async () => {
    state.lockReady = false;
    await render();
    expect(state.guards).toEqual([]);
  });

  it("renders the protected screens once the stored lock is read", async () => {
    await render();
    expect(state.guards.length).toBeGreaterThan(0);
  });
});

describe("RootNavigator Stack.Protected guards", () => {
  function guardFor(name: string) {
    const last = state.guards.slice(-4);
    return last.find((g) => g.names.includes(name))?.guard;
  }

  it("closes the app and opens the lock screen and games in game mode", async () => {
    state.gameMode = true;
    await render();
    expect(guardFor("(app)")).toBe(false);
    expect(guardFor("app-lock")).toBe(true);
    expect(guardFor("games/index")).toBe(true);
    expect(guardFor("games/imposter")).toBe(true);
    expect(guardFor("games/word")).toBe(true);
    expect(guardFor("games/wolf")).toBe(true);
    expect(guardFor("games/potato")).toBe(true);
    expect(guardFor("games/who")).toBe(true);
    expect(guardFor("games/scale")).toBe(true);
    expect(guardFor("games/clue")).toBe(true);
    expect(guardFor("games/plane")).toBe(true);
    expect(guardFor("games/tower")).toBe(true);
    expect(guardFor("games/secret")).toBe(true);
    expect(guardFor("games/bills")).toBe(true);
  });

  it("keeps My Words closed in game mode and open outside it", async () => {
    state.gameMode = true;
    await render();
    for (const name of ["words/index", "words/[id]", "words/review", "words/race"]) expect(guardFor(name)).toBe(false);
    state.gameMode = false;
    await render();
    for (const name of ["words/index", "words/[id]", "words/review", "words/race"]) expect(guardFor(name)).toBe(true);
  });

  it("keeps the amounts screen, which a link can open, closed in game mode and to a signed-out person", async () => {
    await render();
    expect(guardFor("asset-check")).toBe(true);
    state.gameMode = true;
    await render();
    expect(guardFor("asset-check")).toBe(false);
    state.gameMode = false;
    state.isAuthenticated = false;
    await render();
    expect(guardFor("asset-check")).toBe(false);
  });

  it("opens the app and closes the lock screen outside game mode", async () => {
    await render();
    expect(guardFor("(app)")).toBe(true);
    expect(guardFor("app-lock")).toBe(false);
  });
});
