"use client";

import { useLang } from "@/lib/i18n";
import {
  CLUE_ANSWER_KEYS,
  CLUE_OUTCOMES,
  CLUE_OUTCOME_LOOK,
  GAME_THEME,
  fillTemplate,
  type ClueOutcome,
} from "@/lib/clue-game";
import { action, screen } from "../styles";

// The guesser's screen, on their colour: the surviving clues only, never the word or the
// writers. With no clue left the word can only be passed.
export default function ClueGuess({
  guesser,
  clues,
  onAnswer,
}: {
  guesser: string;
  clues: readonly string[];
  onAnswer: (outcome: ClueOutcome) => void;
}) {
  const { t } = useLang();
  const none = clues.length === 0;
  const answers: readonly ClueOutcome[] = none ? ["passed"] : CLUE_OUTCOMES;

  return (
    <div className={`${screen} text-center`}>
      <p className="break-words pt-2 text-2xl font-bold leading-[31px]">{fillTemplate(t.clueGuessHint, { name: guesser })}</p>
      {none ? (
        <p className="my-auto text-lg">{t.clueNoClues}</p>
      ) : (
        <ul className="my-auto space-y-3">
          {clues.map((clue, i) => (
            <li
              key={i}
              className="break-words rounded-[18px] bg-white p-[18px] text-[30px] font-bold leading-9"
              style={{ color: GAME_THEME.ink }}
            >
              {clue}
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        {answers.map((outcome) => (
          <button
            key={outcome}
            type="button"
            onClick={() => onAnswer(outcome)}
            className={`${action.dark} flex-1 !px-2`}
          >
            <span aria-hidden="true">{CLUE_OUTCOME_LOOK[outcome].mark} </span>
            {t[CLUE_ANSWER_KEYS[outcome]]}
          </button>
        ))}
      </div>
    </div>
  );
}
