"use client";

import { fillTemplate } from "@/lib/word-game";
import { useLang } from "@/lib/i18n";
import type { TowerPhase } from "@/lib/book-tower";
import SoloHud from "../SoloHud";

export default function TowerOverlay({
  phase,
  score,
  perfect,
  best,
  newBest,
  guard,
  ink,
  onAgain,
}: {
  phase: TowerPhase;
  score: number;
  /** "Perfect!" shows under the score right after a perfect drop. */
  perfect: boolean;
  best: number;
  newBest: boolean;
  guard: boolean;
  /** Text colour over the page, from the page's palette: the app's gray classes flip in the dark theme. */
  ink: string;
  onAgain: () => void;
}) {
  const { t } = useLang();
  const digits = "font-bold tabular-nums";
  if (phase === "playing") {
    return (
      <>
        <SoloHud main={score} side={fillTemplate(t.soloBest, { n: String(best) })} ink={ink} />
        {perfect && (
          <p className="pointer-events-none absolute inset-x-0 top-5 text-center text-xl font-bold" style={{ color: ink }}>
            {t.towerPerfect}
          </p>
        )}
      </>
    );
  }
  if (phase === "ready" || phase === "paused") {
    return (
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center" style={{ color: ink }}>
        {phase === "ready" ? <p className="text-base font-semibold">{fillTemplate(t.soloBest, { n: String(best) })}</p> : <p className={`text-5xl ${digits}`}>{score}</p>}
        <p className="text-xl font-bold">{phase === "ready" ? t.soloTapToStart : t.soloTapToContinue}</p>
        {phase === "ready" && <p className="text-sm">{t.towerKeyHint}</p>}
      </div>
    );
  }
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black/20 p-6">
      <div className="w-full max-w-xs space-y-3 rounded-[26px] bg-surface p-6 text-center text-gray-900">
        <p className="text-base text-gray-600">{t.soloScore}</p>
        <p className={`text-5xl ${digits}`}>{score}</p>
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
