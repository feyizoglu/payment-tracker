import { describe, it, expect, vi, beforeEach } from "vitest";
import { createElement, type ReactElement } from "react";
import { EMPTY_LOCK, type AppLockState } from "@ptracker/shared/app-lock";

const s = vi.hoisted(() => ({
  lock: null as unknown,
  path: "/games",
  canGoBack: false,
  update: vi.fn(async (_next: unknown) => undefined),
  alert: vi.fn(),
}));

vi.mock("expo-router", () => ({
  usePathname: () => s.path,
  router: { canGoBack: () => s.canGoBack, back: vi.fn(), replace: vi.fn(), push: vi.fn() },
}));
vi.mock("expo-router/react-navigation", () => ({ usePreventRemove: vi.fn() }));
vi.mock("react-native", () => ({
  Alert: { alert: s.alert },
  KeyboardAvoidingView: () => null,
  Platform: { OS: "android" },
  Pressable: () => null,
  ScrollView: () => null,
  Text: () => null,
  View: () => null,
}));
vi.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
vi.mock("@/components/ui/icon-button", () => ({ IconButton: () => null }));
vi.mock("@/lib/game-theme", () => ({ gameDarkVars: { dark: true } }));
vi.mock("@ptracker/shared/i18n", () => ({ useLang: () => ({ t: { back: "BACK", gameModeExit: "EXIT" } }) }));
vi.mock("@/lib/app-lock-context", () => ({ useAppLock: () => ({ ready: true, lock: s.lock, update: s.update }) }));
vi.mock("@/lib/app-lock-storage", () => ({
  randomSalt: () => "salt",
  sha256Hex: async (text: string) => `h(${text})`,
}));
vi.mock("@/components/lock/pin-setup", () => ({ PinSetup: () => null }));
vi.mock("@/components/lock/pin-screen", () => ({ PinScreen: () => null }));

import { router } from "expo-router";
import { KeyboardAvoidingView, Pressable, ScrollView, Text, View } from "react-native";
import AppLockScreen from "@/app/app-lock";
import { GameScreen } from "@/components/games/game-screen";
import { GamesPinSetup } from "@/components/games/game-mode-entry";
import { PinScreen } from "@/components/lock/pin-screen";
import { PinSetup } from "@/components/lock/pin-setup";
import { IconButton } from "@/components/ui/icon-button";
import { GAME_THEME } from "@ptracker/shared/imposter";
import { gameDarkVars } from "@/lib/game-theme";

type Props = Record<string, unknown> & { children?: unknown };
type Node = ReactElement<Props>;

const withPin: AppLockState = { ...EMPTY_LOCK, pinHash: "h", salt: "s" };

function nodes(node: unknown): Node[] {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const el = node as Node;
  return [el, ...nodes(el.props.children)];
}

function text(node: unknown): string {
  if (Array.isArray(node)) return node.map(text).join("");
  if (typeof node === "string") return node;
  if (!node || typeof node !== "object" || !("props" in node)) return "";
  return text((node as Node).props.children);
}

function pressable(label: string, props: { confirmBack?: boolean; onBack?: () => void } = {}) {
  const tree = GameScreen({ title: "Game", children: null, ...props }) as Node;
  return nodes(tree).find((n) => (n.type === IconButton ? n.props.label === label : n.type === Pressable && text(n).includes(label)));
}

beforeEach(() => {
  vi.clearAllMocks();
  s.lock = withPin;
  s.path = "/games";
  s.canGoBack = false;
});

describe("AppLockScreen onUnlock", () => {
  it("leaves game mode with the checked state", async () => {
    const tree = AppLockScreen() as Node;
    const screen = nodes(tree).find((n) => n.type === PinScreen)!;
    await (screen.props.onUnlock as (next: AppLockState) => Promise<void>)({ ...withPin, gameMode: true, failures: 0 });
    expect(s.update).toHaveBeenCalledWith({ ...withPin, gameMode: false, failures: 0 });
  });
});

describe("GamesPinSetup", () => {
  it("saves the new PIN and enters game mode", async () => {
    s.lock = EMPTY_LOCK;
    const setup = nodes(GamesPinSetup({ title: "Games" })).find((n) => n.type === PinSetup)!;
    await (setup.props.onDone as (pin: string) => Promise<void>)("1234");
    expect(s.update).toHaveBeenCalledWith(
      expect.objectContaining({ pinHash: "h(salt1234)", salt: "salt", gameMode: true })
    );
  });
});

describe("GameScreen hidden back", () => {
  it("hides the back action on the games list in game mode", () => {
    s.lock = { ...withPin, gameMode: true };
    expect(pressable("BACK")).toBeUndefined();
  });

  it("shows the back action outside game mode", () => {
    expect(pressable("BACK")).toBeDefined();
  });
});

describe("GameScreen back fallback", () => {
  it("goes to the games list in game mode when there is no history", () => {
    s.lock = { ...withPin, gameMode: true };
    s.path = "/games/imposter";
    (pressable("BACK")!.props.onPress as () => void)();
    expect(router.replace).toHaveBeenCalledWith("/games");
  });

  it("goes to Payments outside game mode when there is no history", () => {
    (pressable("BACK")!.props.onPress as () => void)();
    expect(router.replace).toHaveBeenCalledWith("/");
  });
});

describe("GameScreen back during a game", () => {
  it("asks before leaving a game in progress and leaves only on Leave", () => {
    s.path = "/games/imposter";
    s.canGoBack = true;
    (pressable("BACK", { confirmBack: true })!.props.onPress as () => void)();
    expect(router.back).not.toHaveBeenCalled();
    const buttons = s.alert.mock.calls[0][2] as { onPress?: () => void }[];
    buttons[1].onPress!();
    expect(router.back).toHaveBeenCalledTimes(1);
  });
});

describe("GameScreen own back", () => {
  it("hands the header back to the screen when it has its own", () => {
    s.path = "/games/wolf";
    s.canGoBack = true;
    const onBack = vi.fn();
    (pressable("BACK", { confirmBack: true, onBack })!.props.onPress as () => void)();
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(s.alert).not.toHaveBeenCalled();
    expect(router.back).not.toHaveBeenCalled();
  });
});

describe("GameScreen header slots", () => {
  const header = (props: { right?: ReactElement; nav?: boolean } = {}) => {
    const tree = GameScreen({ title: "Game", children: null, ...props }) as Node;
    const row = nodes(tree).find((n) => n.type === View && String(n.props.className).includes("border-b"))!;
    return nodes(row.props.children).flatMap((n) => (n.type === IconButton ? [n.props.label] : n.type === Pressable || n.type === Text ? [text(n)] : []))
      .filter((label, i, all) => label !== all[i - 1]);
  };

  it("shows the exit after the title on the games list in game mode, where there is no back", () => {
    s.lock = { ...withPin, gameMode: true };
    expect(header()).toEqual(["Game", "EXIT"]);
  });

  it("leads back to the list, with no exit of its own, on the other game screens", () => {
    s.lock = { ...withPin, gameMode: true };
    s.path = "/games/imposter";
    expect(header()).toEqual(["BACK", "Game"]);
  });

  it("shows the screen's own action before the exit", () => {
    s.lock = { ...withPin, gameMode: true };
    expect(header({ right: createElement(Pressable, null, "FLAG") })).toEqual(["Game", "FLAG", "EXIT"]);
  });

  it("has no exit outside game mode", () => {
    expect(header()).toEqual(["BACK", "Game"]);
  });

  it("hides every header control when asked, keeping only the title", () => {
    s.lock = { ...withPin, gameMode: true };
    expect(header({ nav: false, right: createElement(Pressable, null, "FLAG") })).toEqual(["Game"]);
    s.path = "/games/who";
    expect(header({ nav: false })).toEqual(["Game"]);
    s.lock = withPin;
    expect(header({ nav: false })).toEqual(["Game"]);
  });
});

describe("GameScreen exit button", () => {
  it("opens the lock screen from the games list in game mode", () => {
    s.lock = { ...withPin, gameMode: true };
    (pressable("EXIT")!.props.onPress as () => void)();
    expect(router.push).toHaveBeenCalledWith("/app-lock");
  });

  it("is hidden on the lock screen itself", () => {
    s.lock = { ...withPin, gameMode: true };
    s.path = "/app-lock";
    expect(pressable("EXIT")).toBeUndefined();
  });
});

describe("GameScreen tone and body", () => {
  type ScreenProps = Parameters<typeof GameScreen>[0];
  const screen = (props: Partial<ScreenProps> = {}) => GameScreen({ title: "Game", children: "BODY", ...props }) as Node;
  const styles = (node: Node) => [node.props.style].flat();

  it("follows the app theme by default", () => {
    const tree = screen();
    expect(tree.type).toBe(KeyboardAvoidingView);
    expect(String(tree.props.className)).toContain("bg-gray-50");
    expect(nodes(tree).some((n) => n.props.style === gameDarkVars)).toBe(false);
  });

  it("draws the game tone on the fixed dark background with the dark palette", () => {
    const tree = screen({ tone: "game" });
    expect(String(tree.props.className)).not.toContain("bg-gray-50");
    expect(styles(tree)).toContainEqual({ backgroundColor: GAME_THEME.bg });
    const themed = nodes(tree).find((n) => n.type === View && n.props.style === gameDarkVars)!;
    expect(text(themed)).toContain("BODY");
  });

  it("fills the body with the player's colour", () => {
    const body = nodes(screen({ tone: "game", color: "#FF6B6B" })).find((n) => n.type === ScrollView)!;
    expect(body.props.style).toEqual({ backgroundColor: "#FF6B6B" });
    expect(nodes(screen({ tone: "game" })).find((n) => n.type === ScrollView)!.props.style).toBeNull();
  });

  it("does not scroll when asked, so holding the card is never taken for a scroll", () => {
    const tree = screen({ tone: "game", color: "#FF6B6B", scroll: false });
    expect(nodes(tree).some((n) => n.type === ScrollView)).toBe(false);
    const body = nodes(tree).find((n) => n.type === View && styles(n).some((s) => s && (s as { backgroundColor?: string }).backgroundColor === "#FF6B6B"))!;
    expect(text(body)).toBe("BODY");
  });
});
