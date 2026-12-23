"use client";

import { useLang } from "@/lib/i18n";
import { CLUE_STRIKE_KEYS, clueStrikeReason, fillTemplate, type ClueEntry } from "@/lib/clue-game";
import { action, screen } from "../styles";

// For the clue givers only: the word, every clue and its writer. A tap strikes or restores a
// clue; the label says which, not only the line through it.
export default function ClueCheck({
  word,
  guesser,
  clues,
  onStrike,
  onDone,
}: {
  word: string;
  guesser: string;
  clues: readonly ClueEntry[];
  onStrike: (index: number) => void;
  onDone: () => void;
}) {
  const { t } = useLang();
  return (
    <div className={`${screen} text-center`}>
      <p className="break-words pt-1 font-semibold text-[#F78FB3]">{fillTemplate(t.clueCheckHint, { name: guesser })}</p>
      <div className="space-y-1">
        <p className="text-sm text-gray-500">{t.clueTheWord}</p>
        <p className="break-words text-[44px] font-bold leading-[50px] text-gray-900">{word}</p>
      </div>
      <p className="text-[15px] leading-[21px] text-gray-500">{t.clueCheckIntro}</p>
      <ul className="space-y-2.5 text-left">
        {clues.map((c, i) => {
          const why = clueStrikeReason(c);
          const reason = why === null ? null : t[CLUE_STRIKE_KEYS[why]];
          const label =
            reason === null
              ? fillTemplate(t.clueKeptLabel, { clue: c.text, name: c.giver })
              : fillTemplate(t.clueStruckLabel, { clue: c.text, name: c.giver, reason });
          return (
            <li key={i}>
              <button
                type="button"
                aria-label={label}
                onClick={() => onStrike(i)}
                className={`flex min-h-[68px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-2 ${
                  reason === null ? "border-transparent bg-gray-100 hover:bg-gray-200" : "border-gray-300 hover:bg-gray-100"
                }`}
              >
                <span className="min-w-0">
                  <span
                    className={`block break-words text-[21px] font-semibold leading-7 ${reason === null ? "text-gray-900" : "text-gray-500 line-through"}`}
                  >
                    {c.text}
                  </span>
                  {reason !== null && <span className="block text-sm leading-[18px] text-[#FCA5A5]">{reason}</span>}
                </span>
                <span className="shrink-0 break-words text-[15px] text-gray-500">{c.giver}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={onDone}
        className={`${action.primary} mt-auto`}
      >
        {fillTemplate(t.clueToGuess, { name: guesser })}
      </button>
    </div>
  );
}
