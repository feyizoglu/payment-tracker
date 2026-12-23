"use client";

import { useLang } from "@/lib/i18n";
import {
  WORD_RESULT_KEYS,
  WORD_RESULT_LOOK,
  fillTemplate,
  signedPoints,
  teamColor,
  turnPoints,
  type TurnResult,
  type WordTeam,
} from "@/lib/word-game";
import WordScores from "./WordScores";
import { action, screen } from "../styles";

export default function WordSummary({
  team,
  teams,
  scores,
  results,
  outOfWords,
  onNext,
  onEnd,
}: {
  team: number;
  teams: readonly WordTeam[];
  scores: readonly number[];
  results: readonly TurnResult[];
  outOfWords: boolean;
  onNext: () => void;
  onEnd: () => void;
}) {
  const { t } = useLang();
  return (
    <div className={`${screen} text-center`}>
      <p className="pt-3 text-gray-500">{outOfWords ? t.wordNoWordsLeft : t.wordTimeUp}</p>
      <p className="-mt-3 break-words text-[28px] font-bold leading-[34px]" style={{ color: teamColor(team) }}>
        {fillTemplate(t.wordTurnPoints, { team: teams[team].name, points: signedPoints(turnPoints(results)) })}
      </p>
      {results.length > 0 && (
        <ul className="divide-y divide-gray-100 text-left">
          {results.map((r, i) => (
            <li key={i} className="flex min-h-12 items-center justify-between gap-3 py-2">
              <span className="min-w-0 break-words text-[17px] text-gray-900">{r.card.word}</span>
              <span className="shrink-0 text-[15px] font-semibold" style={{ color: WORD_RESULT_LOOK[r.result].color }}>
                {WORD_RESULT_LOOK[r.result].mark} {t[WORD_RESULT_KEYS[r.result]]}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto">
        <WordScores teams={teams} scores={scores} />
      </div>
      <div className="flex flex-col gap-1">
        <button
          type="button"
          onClick={onNext}
          className={action.primary}
        >
          {t.wordNext}
        </button>
        <button
          type="button"
          onClick={onEnd}
          className={action.quiet}
        >
          {t.wordEndGame}
        </button>
      </div>
    </div>
  );
}
