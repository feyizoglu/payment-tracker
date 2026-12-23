import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ReactElement } from "react";
import { existsSync } from "node:fs";
import path from "node:path";

const s = vi.hoisted(() => ({ scheme: "light", push: vi.fn() }));
vi.mock("react-native", () => ({ Pressable: () => null, Text: () => null, View: () => null, useColorScheme: () => s.scheme }));
vi.mock("expo-router", () => ({ router: { push: s.push } }));
vi.mock("expo-symbols", () => ({ SymbolView: () => null }));
vi.mock("@ptracker/shared/i18n", () => ({
  useLang: () => ({ t: new Proxy({}, { get: (_, key) => String(key) }), lang: "en", setLang: () => undefined }),
}));
vi.mock("@/components/games/game-mode-entry", () => ({ useEnterGameModeOnce: () => true, GamesPinSetup: () => null }));
vi.mock("@/components/games/game-screen", () => ({ GameScreen: () => null }));

import { Pressable } from "react-native";
import GamesScreen from "@/app/games/index";
import { GAMES_ALONE, GAMES_TOGETHER } from "@ptracker/shared/game-list";

type Node = ReactElement<Record<string, unknown> & { children?: unknown }>;

// Renders the list's own components in place; the mocked native ones stay as they are.
function nodes(node: unknown): Node[] {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const el = node as Node;
  const own = typeof el.type === "function" && ["Section", "Tile"].includes(el.type.name);
  return [el, ...nodes(own ? (el.type as (p: unknown) => unknown)(el.props) : el.props.children)];
}

const tiles = () => nodes(GamesScreen()).filter((n) => n.type === Pressable);
const all = [...GAMES_TOGETHER, ...GAMES_ALONE];

beforeEach(() => {
  s.scheme = "light";
  s.push.mockClear();
});

describe("Games list", () => {
  it("opens each game, the ones played together first", () => {
    for (const tile of tiles()) (tile.props.onPress as () => void)();
    expect(s.push.mock.calls.map(([to]) => to)).toEqual(all.map((g) => `/games/${g.id}`));
  });

  it("lists only games that have a screen", () => {
    for (const { id } of all) expect(existsSync(path.resolve(__dirname, `../app/games/${id}.tsx`))).toBe(true);
  });

  it("darkens the tiles with the phone's theme", () => {
    const first = () => tiles()[0].props.style;
    expect(first()).toEqual({ backgroundColor: all[0].light.tile });
    s.scheme = "dark";
    expect(first()).toEqual({ backgroundColor: all[0].dark.tile });
  });
});
