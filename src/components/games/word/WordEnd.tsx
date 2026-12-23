"use client";

import { useLang } from "@/lib/i18n";
import { GAME_THEME, teamColor, winner, type WordTeam } from "@/lib/word-game";
import WordScores from "./WordScores";
import { action, screen } from "../styles";

export default function WordEnd({
  teams,
  scores,
  outOfWords,
  onPlayAgain,
  onNewGame,
}: {
  teams: readonly WordTeam[];
  scores: readonly [number, number];
  outOfWords: boolean;
  onPlayAgain: () => void;
  onNewGame: () => void;
}) {
  const { t } = useLang();
  const win = winner(scores);
  return (
    <div className={`${screen} text-center`}>
      {outOfWords && <p className="text-sm text-gray-500">{t.wordNoWordsLeft}</p>}
      <p className="text-3xl font-bold" style={{ color: win === null ? GAME_THEME.text : teamColor(win) }}>
        {win === null ? t.wordDraw : t.wordWins.replace("{team}", () => teams[win].name)}
      </p>
      <WordScores teams={teams} scores={scores} />
      <div className="mt-auto flex flex-col gap-1 pt-2">
        <button
          type="button"
          onClick={onPlayAgain}
          className={action.primary}
        >
          {t.wordPlayAgain}
        </button>
        <button
          type="button"
          onClick={onNewGame}
          className={action.quiet}
        >
          {t.wordNewGame}
        </button>
      </div>
    </div>
  );
}
