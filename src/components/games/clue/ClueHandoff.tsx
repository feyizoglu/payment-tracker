"use client";

import { useLang } from "@/lib/i18n";
import { fillTemplate } from "@/lib/clue-game";
import { action, screen } from "../styles";

// Seen by the whole table, the guesser too: render it on the guesser's colour, never with the word.
export default function ClueHandoff({
  guesser,
  next,
  round,
  total,
  score,
  onBegin,
}: {
  guesser: string;
  /** The first clue giver, who takes the phone. */
  next: string;
  /** 1-based. */
  round: number;
  total: number;
  score: number;
  onBegin: () => void;
}) {
  const { t } = useLang();
  return (
    <div className={`${screen} text-center`}>
      <p className="mt-auto text-[15px] font-semibold">
        {fillTemplate(t.clueRound, { n: String(round), total: String(total) })} ·{" "}
        {fillTemplate(t.clueScoreSoFar, { n: String(score) })}
      </p>
      <p className="break-words text-[32px] font-bold leading-10">{fillTemplate(t.clueGuesses, { name: guesser })}</p>
      <p className="break-words text-lg font-semibold">{fillTemplate(t.clueDontLook, { name: guesser, next })}</p>
      <button
        type="button"
        onClick={onBegin}
        className={`${action.dark} mt-auto`}
      >
        {t.clueBegin}
      </button>
    </div>
  );
}
