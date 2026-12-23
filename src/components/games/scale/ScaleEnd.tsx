"use client";

import { useLang } from "@/lib/i18n";
import { GAME_THEME, fillTemplate, scaleWinner, teamColor, type WordTeam } from "@/lib/scale-game";
import WordScores from "../word/WordScores";
import { action, screen } from "../styles";

export default function ScaleEnd({
  teams,
  scores,
  onPlayAgain,
  onNewGame,
}: {
  teams: readonly WordTeam[];
  scores: readonly [number, number];
  onPlayAgain: () => void;
  onNewGame: () => void;
}) {
  const { t } = useLang();
  const win = scaleWinner(scores);

  return (
    <div className={`${screen} text-center`}>
      {win === null ? (
        <p className="text-4xl font-bold">{t.scaleTie}</p>
      ) : (
        <p
          className="break-words rounded-2xl px-4 py-6 text-4xl font-bold"
          style={{ backgroundColor: teamColor(win), color: GAME_THEME.ink }}
        >
          {fillTemplate(t.scaleWins, { team: teams[win].name })}
        </p>
      )}
      <WordScores teams={teams} scores={scores} />
      <div className="mt-auto flex flex-col gap-1 pt-2">
        <button
          type="button"
          onClick={onPlayAgain}
          className={action.primary}
        >
          {t.scalePlayAgain}
        </button>
        <button
          type="button"
          onClick={onNewGame}
          className={action.quiet}
        >
          {t.scaleNewGame}
        </button>
      </div>
    </div>
  );
}
