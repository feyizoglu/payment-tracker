"use client";

import { useLang } from "@/lib/i18n";
import type { ScalePair } from "@/lib/scale-game";
import ScaleNeedle from "./ScaleNeedle";
import { ScaleEnds } from "./ScaleTrack";
import { action, screen } from "../styles";

// The team moves the needle; Lock in takes a second tap.
export default function ScaleGuess({
  pair,
  team,
  color,
  needle,
  confirming,
  onMove,
  onLock,
}: {
  pair: ScalePair;
  team: string;
  color: string;
  needle: number;
  /** Lock in was tapped once: the next tap locks the needle. */
  confirming: boolean;
  onMove: (needle: number) => void;
  onLock: () => void;
}) {
  const { t } = useLang();
  return (
    <div className={screen}>
      <div className="my-auto space-y-6">
        <div className="space-y-1.5 text-center">
          <p className="break-words text-[38px] font-bold leading-[44px]" style={{ color }}>
            {team}
          </p>
          <p className="leading-[23px] text-gray-500">{t.scaleGuessHint}</p>
        </div>
        <div className="space-y-2.5">
          <ScaleEnds pair={pair} />
          <ScaleNeedle value={needle} onMove={onMove} />
        </div>
      </div>
      <button
        type="button"
        onClick={onLock}
        className={action.primary}
      >
        {confirming ? t.scaleConfirm : t.scaleLockIn}
      </button>
    </div>
  );
}
