"use client";

import { useLang } from "@/lib/i18n";
import {
  CLUE_OUTCOME_KEYS,
  CLUE_OUTCOME_LOOK,
  clueRating,
  clueScore,
  fillTemplate,
  type ClueRoundResult,
} from "@/lib/clue-game";
import { action, choiceLabel, screen } from "../styles";

export default function ClueEnd({
  results,
  onPlayAgain,
  onNewGame,
}: {
  results: readonly ClueRoundResult[];
  onPlayAgain: () => void;
  onNewGame: () => void;
}) {
  const { t } = useLang();
  const score = clueScore(results);
  const total = results.length;

  return (
    <div className={`${screen} text-center`}>
      <p className="pt-3 text-[52px] font-bold leading-[60px]">{fillTemplate(t.clueEndScore, { n: String(score), total: String(total) })}</p>
      <p className="text-lg font-semibold">{t[clueRating(score, total)]}</p>
      <h3 className={choiceLabel}>{t.clueWords}</h3>
      <ul className="space-y-2 text-left">
        {results.map((r, i) => {
          const look = CLUE_OUTCOME_LOOK[r.outcome];
          return (
            <li
              key={i}
              className="flex items-center justify-between gap-3 rounded-[14px] bg-gray-100 px-4 py-3"
            >
              <span className="min-w-0 break-words text-gray-900">{r.word.word}</span>
              <span className="shrink-0 text-sm font-semibold" style={{ color: look.color }}>
                <span aria-hidden="true">{look.mark} </span>
                {t[CLUE_OUTCOME_KEYS[r.outcome]]}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto flex flex-col gap-1 pt-2">
        <button
          type="button"
          onClick={onPlayAgain}
          className={action.primary}
        >
          {t.cluePlayAgain}
        </button>
        <button
          type="button"
          onClick={onNewGame}
          className={action.quiet}
        >
          {t.clueNewGame}
        </button>
      </div>
    </div>
  );
}
