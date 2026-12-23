"use client";

import { useLang } from "@/lib/i18n";
import { GAME_THEME, fillTemplate, whoWinners } from "@/lib/who-game";
import WhoScores from "./WhoScores";
import { action, screen } from "../styles";

export default function WhoEnd({
  names,
  colors,
  scores,
  onPlayAgain,
  onNewGame,
}: {
  names: readonly string[];
  colors: readonly string[];
  scores: readonly number[];
  onPlayAgain: () => void;
  onNewGame: () => void;
}) {
  const { t } = useLang();
  const winners = whoWinners(scores);
  const winner = winners.length === 1 ? winners[0] : null;

  return (
    <div className={`${screen} text-center`}>
      {winner === null ? (
        <p className="text-4xl font-bold">{t.whoTie}</p>
      ) : (
        <p
          className="break-words rounded-2xl px-4 py-6 text-4xl font-bold"
          style={{ backgroundColor: colors[winner], color: GAME_THEME.ink }}
        >
          {fillTemplate(t.whoWins, { name: names[winner] })}
        </p>
      )}
      <WhoScores names={names} colors={colors} scores={scores} />
      <div className="mt-auto flex flex-col gap-1 pt-2">
        <button
          type="button"
          onClick={onPlayAgain}
          className={action.primary}
        >
          {t.whoPlayAgain}
        </button>
        <button
          type="button"
          onClick={onNewGame}
          className={action.quiet}
        >
          {t.whoNewGame}
        </button>
      </div>
    </div>
  );
}
