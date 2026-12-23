"use client";

import { useLang } from "@/lib/i18n";
import { fillTemplate, type ScalePair } from "@/lib/scale-game";
import { ScaleBar, ScaleEnds } from "./ScaleTrack";
import { action, screen } from "../styles";

// Only the clue giver looks: the pair and the target's band.
export default function ScaleSecret({ pair, target, onHide }: { pair: ScalePair; target: number; onHide: () => void }) {
  const { t } = useLang();
  return (
    <div className={screen}>
      <div className="my-auto space-y-3">
        <p className="pb-3 text-center leading-[23px] text-gray-500">{t.scaleSecretHint}</p>
        <ScaleEnds pair={pair} />
        <ScaleBar target={target} label={`${t.scaleTarget}, ${fillTemplate(t.scaleNeedleValue, { n: String(target) })}`} />
        <p className="text-center text-sm text-gray-500">{t.scaleBandHint}</p>
      </div>
      <button
        type="button"
        onClick={onHide}
        className={action.primary}
      >
        {t.scaleHide}
      </button>
    </div>
  );
}
