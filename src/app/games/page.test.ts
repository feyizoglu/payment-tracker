import { describe, it, expect, vi } from "vitest";
import { createElement, Fragment, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

vi.mock("@/components/games/GamesShell", () => ({
  default: ({ children }: { children?: ReactNode }) => createElement(Fragment, null, children),
}));

import GamesPage from "./page";
import { GAMES_ALONE, GAMES_TOGETHER } from "@/lib/game-list";
import { LanguageProvider, translationsFor } from "@/lib/i18n";

const html = renderToStaticMarkup(createElement(LanguageProvider, { initialLang: "tr" }, createElement(GamesPage)));
const links = [...html.matchAll(/<a href="([^"]+)"[^>]*>(.*?)<\/a>/g)].map((m) => ({ href: m[1], body: m[2] }));

describe("GamesPage", () => {
  it("lists the games played together first, then the ones played alone", () => {
    expect(links.map((l) => l.href)).toEqual([...GAMES_TOGETHER, ...GAMES_ALONE].map((g) => `/games/${g.id}`));
    expect(html.indexOf("Birlikte")).toBeLessThan(html.indexOf("/games/imposter"));
    expect(html.indexOf("Tek başına")).toBeGreaterThan(html.indexOf("/games/clue"));
    expect(html.indexOf("Tek başına")).toBeLessThan(html.indexOf("/games/secret"));
  });

  it("links only to pages that exist", () => {
    for (const { href } of links) expect(existsSync(fileURLToPath(new URL(`..${href}/page.tsx`, import.meta.url)))).toBe(true);
  });

  it("shows each game's name, tagline and who can play", () => {
    const wolf = links.find((l) => l.href === "/games/wolf")!.body;
    expect(wolf).toContain("Kurt Gecesi");
    expect(wolf).toContain("Gece seç, gündüz kurtları bul");
    expect(wolf).toContain("5-12 kişi");
  });

  it("gives every game its own name, tagline and colours, remapped in the dark theme", () => {
    const t = translationsFor("tr");
    const escaped = (text: string) => renderToStaticMarkup(createElement(Fragment, null, text));
    const anchors = [...html.matchAll(/<a href="\/games\/([^"]+)" style="([^"]*)"/g)].map((m) => ({ id: m[1], style: m[2] }));
    const games = [...GAMES_TOGETHER, ...GAMES_ALONE];
    expect(anchors.map((a) => a.id)).toEqual(games.map((g) => g.id));
    games.forEach((game, i) => {
      expect(links[i].body).toContain(escaped(t[game.title]));
      expect(links[i].body).toContain(escaped(t[game.tagline]));
      expect(anchors[i].style).toBe(
        `--tile:${game.light.tile};--ink:${game.light.ink};--tile-dark:${game.dark.tile};--ink-dark:${game.dark.ink}`
      );
    });
  });
});
