"use client";

import { useLang } from "@/lib/i18n";
import { fillTemplate, type WordTeam } from "@/lib/word-game";
import WordScores from "./WordScores";
import { action, screen } from "../styles";

// Hands the phone to the next describer. It sits on that team's colour.
export default function WordHandoff({
  describer,
  teamName,
  teams,
  scores,
  onBegin,
  onEnd,
}: {
  describer: string;
  teamName: string;
  teams: readonly WordTeam[];
  scores: readonly number[];
  onBegin: () => void;
  onEnd: () => void;
}) {
  const { t } = useLang();
  return (
    <div className={`${screen} text-center`}>
      <p className="mt-auto break-words text-[32px] font-bold leading-10">
        {fillTemplate(t.wordGiveTo, { name: describer, team: teamName })}
      </p>
      <p className="text-[15px]">{t.wordHandoffHint}</p>
      <WordScores teams={teams} scores={scores} />
      <button
        type="button"
        onClick={onBegin}
        className={`${action.dark} mt-auto`}
      >
        {t.wordBegin}
      </button>
      <button type="button" onClick={onEnd} className="min-h-12 text-[17px] font-semibold">
        {t.wordEndGame}
      </button>
    </div>
  );
}
