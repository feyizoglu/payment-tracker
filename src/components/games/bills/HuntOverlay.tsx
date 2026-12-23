"use client";

import { fillTemplate } from "@/lib/word-game";
import { useLang } from "@/lib/i18n";
import type { HuntPhase } from "@/lib/bill-hunt";
import SoloHud from "../SoloHud";

export default function HuntOverlay({
  phase,
  month,
  coins,
  score,
  sped,
  best,
  newBest,
  guard,
  ink,
  onStart,
  onSpeedUp,
  onCallBack,
  onAgain,
}: {
  phase: HuntPhase;
  month: number;
  coins: number;
  score: number;
  /** The throw already runs fast. */
  sped: boolean;
  best: number;
  newBest: boolean;
  guard: boolean;
  /** Text colour over the board, from the board's palette: the app's gray classes flip in the dark theme. */
  ink: string;
  onStart: () => void;
  onSpeedUp: () => void;
  onCallBack: () => void;
  onAgain: () => void;
}) {
  const { t } = useLang();
  if (phase === "ready") {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center" style={{ color: ink }}>
        <p className="text-base font-semibold">{fillTemplate(t.soloBest, { n: String(best) })}</p>
        <p className="max-w-xs text-base leading-[23px]">{t.huntDesc}</p>
        <button type="button" onClick={onStart} className="min-h-[54px] min-w-40 rounded-[14px] bg-blue-600 px-6 text-[17px] font-semibold text-white">
          {t.huntStart}
        </button>
        <p className="text-sm">{t.huntHint}</p>
      </div>
    );
  }
  if (phase === "aiming" || phase === "throwing") {
    return (
      <>
        <SoloHud
          main={fillTemplate(t.huntMonth, { n: String(month) })}
          side={fillTemplate(coins === 1 ? t.huntCoinsOne : t.huntCoins, { n: String(coins) })}
          ink={ink}
        />
        {phase === "throwing" ? (
          <div className="absolute inset-x-0 bottom-2 flex justify-center gap-2">
            <button type="button" onClick={onSpeedUp} disabled={sped} className="min-h-11 rounded-xl bg-black/70 px-4 text-[15px] font-semibold text-white disabled:opacity-40">
              {t.huntSpeedUp}
            </button>
            <button type="button" onClick={onCallBack} className="min-h-11 rounded-xl bg-black/70 px-4 text-[15px] font-semibold text-white">
              {t.huntCallBack}
            </button>
          </div>
        ) : (
          <p className="pointer-events-none absolute inset-x-0 bottom-4 text-center text-base" style={{ color: ink }}>
            {t.huntHint}
          </p>
        )}
      </>
    );
  }
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black/20 p-6">
      <div className="w-full max-w-xs space-y-3 rounded-[26px] bg-surface p-6 text-center text-gray-900">
        <p className="text-base text-gray-600">{t.huntScore}</p>
        <p className="text-5xl font-bold tabular-nums">{score}</p>
        {newBest ? <p className="font-semibold text-amber-600 dark:text-amber-400">{t.soloNewBest}</p> : <p className="text-sm">{fillTemplate(t.soloBest, { n: String(best) })}</p>}
        <div className="flex flex-col gap-1 pt-2">
          <button type="button" disabled={guard} onClick={onAgain} className="min-h-[54px] rounded-[14px] bg-blue-600 text-[17px] font-semibold text-white disabled:bg-gray-200 disabled:text-gray-600">
            {t.soloAgain}
          </button>
          <a href="/games" aria-disabled={guard} className={`flex min-h-12 items-center justify-center rounded-[14px] text-[17px] font-semibold text-gray-700 ${guard ? "pointer-events-none opacity-50" : ""}`}>
            {t.soloBackToGames}
          </a>
        </div>
      </div>
    </div>
  );
}
