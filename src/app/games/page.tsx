"use client";

import type { CSSProperties } from "react";
import GameIcon from "@/components/games/GameIcon";
import GamesShell from "@/components/games/GamesShell";
import { GAMES_ALONE, GAMES_TOGETHER, type GameTile } from "@/lib/game-list";
import { useLang } from "@/lib/i18n";

function Tile({ game }: { game: GameTile }) {
  const { t } = useLang();
  const colors = {
    "--tile": game.light.tile,
    "--ink": game.light.ink,
    "--tile-dark": game.dark.tile,
    "--ink-dark": game.dark.ink,
  } as CSSProperties;
  // Plain <a>, like the shell's links: offline, only a full page load is answered by the service worker.
  return (
    <a
      href={`/games/${game.id}`}
      style={colors}
      className="flex min-h-[148px] flex-col gap-1 rounded-2xl bg-(--tile) p-3.5 text-(--ink) transition hover:brightness-95 dark:bg-(--tile-dark) dark:text-(--ink-dark) dark:hover:brightness-125"
    >
      <span className="flex flex-1 items-start justify-between gap-2">
        <GameIcon id={game.id} />
        <span className="text-right text-[13px] font-medium leading-[18px]">{t[game.tag]}</span>
      </span>
      <span className="text-[17px] font-bold leading-[22px] text-gray-900">{t[game.title]}</span>
      <span className="text-[13px] leading-[18px] text-gray-700">{t[game.tagline]}</span>
    </a>
  );
}

function Section({ title, hint, games }: { title: string; hint: string; games: GameTile[] }) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[17px] font-semibold text-gray-900">{title}</h2>
        <span className="text-sm text-gray-600">{hint}</span>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        {games.map((game) => (
          <Tile key={game.id} game={game} />
        ))}
      </div>
    </section>
  );
}

export default function GamesPage() {
  const { t } = useLang();
  return (
    <GamesShell title={t.games} wide>
      <div className="space-y-7">
        <Section title={t.gamesTogether} hint={t.gamesTogetherHint} games={GAMES_TOGETHER} />
        <Section title={t.gamesAlone} hint={t.gamesAloneHint} games={GAMES_ALONE} />
        <p className="text-sm text-gray-600">{t.gamesOffline}</p>
      </div>
    </GamesShell>
  );
}
