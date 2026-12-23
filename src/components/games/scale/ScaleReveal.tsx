"use client";

import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n";
import {
  SCALE_OUTCOME_KEYS,
  SCALE_REVEAL_LOCK_MS,
  fillTemplate,
  scaleDistanceKey,
  scaleOutcome,
  scalePoints,
  type ScalePair,
  type WordTeam,
} from "@/lib/scale-game";
import WordScores from "../word/WordScores";
import { ScaleBar, ScaleEnds } from "./ScaleTrack";
import { action, screen } from "../styles";

// The band and the needle together, with the points written. Mount it with `key` per turn.
export default function ScaleReveal({
  pair,
  target,
  needle,
  team,
  color,
  teams,
  scores,
  revealedAt,
  onNext,
}: {
  pair: ScalePair;
  target: number;
  needle: number;
  team: string;
  color: string;
  teams: readonly WordTeam[];
  /** Including this turn's points. */
  scores: readonly number[];
  /** When the needle was locked: Next opens SCALE_REVEAL_LOCK_MS later, as in the game. */
  revealedAt: number;
  onNext: () => void;
}) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const distance = Math.abs(needle - target);
  const points = scalePoints(distance);

  useEffect(() => {
    const id = setTimeout(() => setOpen(true), Math.max(0, revealedAt + SCALE_REVEAL_LOCK_MS - Date.now()));
    return () => clearTimeout(id);
  }, [revealedAt]);

  return (
    <div className={`${screen} text-center`}>
      <div className="my-auto space-y-3">
        <p className="text-[38px] font-bold leading-[44px]">{t[SCALE_OUTCOME_KEYS[scaleOutcome(points)]]}</p>
        <p className="break-words pb-3 text-[17px] font-semibold" style={{ color }}>
          {fillTemplate(t.scaleTurnPoints, { team, n: String(points) })}
        </p>
        <ScaleEnds pair={pair} />
        <ScaleBar target={target} needle={needle} />
        <p className="text-gray-500">{fillTemplate(t[scaleDistanceKey(distance)], { n: String(distance) })}</p>
      </div>
      <WordScores teams={teams} scores={scores} />
      <button
        type="button"
        disabled={!open}
        onClick={onNext}
        className={action.primary}
      >
        {t.scaleNext}
      </button>
    </div>
  );
}
