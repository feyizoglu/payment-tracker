"use client";

import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n";
import {
  WHO_ANSWER_COLORS,
  WHO_RESULT_KEYS,
  WHO_RESULT_MARKS,
  WHO_SUMMARY_LOCK_MS,
  WHO_VIBRATE_MS,
  fillTemplate,
  turnPoints,
  type WhoTurnCard,
} from "@/lib/who-game";
import WhoScores from "./WhoScores";
import { action, screen } from "../styles";

// The turn screen is gone once the time is up, so this screen tells the guesser: it vibrates
// and is read out once when it appears. Mount it with `key` per turn.
export default function WhoSummary({
  side,
  endedAt,
  results,
  names,
  colors,
  scores,
  onFlip,
  onNext,
}: {
  /** The player or team whose turn it was. */
  side: number;
  /** When the turn ended: the cards and Next open WHO_SUMMARY_LOCK_MS later, as in the game. */
  endedAt: number;
  results: readonly WhoTurnCard[];
  names: readonly string[];
  colors: readonly string[];
  /** Including this turn's points. */
  scores: readonly number[];
  onFlip: (index: number) => void;
  onNext: () => void;
}) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(WHO_VIBRATE_MS);
    } catch {
      // Vibration is a bonus: a browser that refuses it changes nothing.
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => setOpen(true), Math.max(0, endedAt + WHO_SUMMARY_LOCK_MS - Date.now()));
    return () => clearTimeout(id);
  }, [endedAt]);

  return (
    <div className={`${screen} text-center`}>
      <p role="alert" aria-live="assertive" className="pt-3 text-gray-500">
        {t.whoTimeUp}
      </p>
      <p className="-mt-3 break-words text-[28px] font-bold leading-[34px]" style={{ color: colors[side] }}>
        {fillTemplate(t.whoTurnPoints, { name: names[side], n: String(turnPoints(results)) })}
      </p>
      <p className="text-[15px] leading-[21px] text-gray-500">{t.whoFlipHint}</p>
      <ul className="space-y-2 text-left">
        {results.map((r, i) => (
          <li key={i}>
            <button
              type="button"
              disabled={!open}
              onClick={() => onFlip(i)}
              className="flex w-full items-center justify-between gap-3 rounded-[14px] bg-gray-100 min-h-[54px] px-4 py-2 hover:bg-gray-200 disabled:opacity-60"
            >
              <span className="min-w-0 break-words text-lg font-semibold text-gray-900">{r.card.name}</span>
              <span
                className="shrink-0 text-[15px] font-semibold"
                style={{ color: WHO_ANSWER_COLORS[r.result] }}
              >
                {WHO_RESULT_MARKS[r.result]} {t[WHO_RESULT_KEYS[r.result]]}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <WhoScores names={names} colors={colors} scores={scores} />
      <button
        type="button"
        disabled={!open}
        onClick={onNext}
        className={`${action.primary} mt-auto`}
      >
        {t.whoNext}
      </button>
    </div>
  );
}
