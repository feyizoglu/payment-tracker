"use client";

import { useLang } from "@/lib/i18n";
import { fillTemplate, type WordTeam } from "@/lib/scale-game";
import WordScores from "../word/WordScores";
import { action, screen } from "../styles";

// Hands the phone to the clue giver. It sits on their team's colour.
export default function ScaleHandoff({
  team,
  giver,
  turn,
  turns,
  teams,
  scores,
  onShow,
}: {
  team: string;
  giver: string;
  /** The team's turn, 1-based. */
  turn: number;
  /** Turns per team. */
  turns: number;
  teams: readonly WordTeam[];
  scores: readonly number[];
  onShow: () => void;
}) {
  const { t } = useLang();
  return (
    <div className={`${screen} text-center`}>
      <p className="mt-auto text-[15px] font-semibold">{fillTemplate(t.scaleTurnOf, { n: String(turn), total: String(turns) })}</p>
      <p className="break-words text-[32px] font-bold leading-10">{fillTemplate(t.scaleGives, { team, name: giver })}</p>
      <p className="break-words">{fillTemplate(t.scaleOnlyLooks, { name: giver })}</p>
      <WordScores teams={teams} scores={scores} />
      <button
        type="button"
        onClick={onShow}
        className={`${action.dark} mt-auto`}
      >
        {t.scaleShowTarget}
      </button>
    </div>
  );
}
