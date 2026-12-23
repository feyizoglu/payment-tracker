"use client";

import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n";
import { GAME_THEME, fillTemplate, fuseStage } from "@/lib/hot-potato";
import { screen } from "../styles";

const TICK_MS = 200;
const PULSE_DURATION = { pulse: "1s", fast: "0.5s" } as const;

// The holder's screen, on the holder's colour. It only asks the game to check the fuse; the
// game decides when it goes off. Pass stable callbacks, or the timer and the listener restart
// on every render.
export default function PotatoPlay({
  holder,
  task,
  fuseMs,
  burntMs,
  litAt,
  onPass,
  onTick,
  onPause,
  onResume,
}: {
  holder: string;
  task: string;
  fuseMs: number;
  burntMs: number;
  litAt: number | null;
  onPass: () => void;
  onTick: () => void;
  onPause: () => void;
  onResume: () => void;
}) {
  const { t } = useLang();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
      onTick();
    }, TICK_MS);
    return () => clearInterval(id);
  }, [onTick]);

  // Nobody explodes while the page is hidden or the phone is locked.
  useEffect(() => {
    const onVisibility = () => (document.hidden ? onPause() : onResume());
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [onPause, onResume]);

  const stage = fuseStage({ fuseMs, burntMs, litAt }, now);

  return (
    <div className={`${screen} relative isolate text-center`}>
      {stage !== "calm" && (
        <div
          aria-hidden={true}
          data-pulse={stage}
          className="pointer-events-none absolute -inset-4 -z-10 animate-pulse sm:rounded-2xl bg-white/40 sm:-inset-6"
          style={{ animationDuration: PULSE_DURATION[stage] }}
        />
      )}
      <p className="break-words pt-1 text-[32px] font-bold leading-[38px]">{holder}</p>
      <div
        data-card
        className="flex min-h-[200px] flex-1 items-center justify-center rounded-[26px] p-6"
        style={{ backgroundColor: GAME_THEME.bg, color: GAME_THEME.text }}
      >
        <p className="break-words text-balance text-4xl font-bold leading-[44px]">{task}</p>
      </div>
      <p className="text-[15px] leading-[21px]">{t.potatoSayDifferent}</p>
      <button
        type="button"
        onClick={onPass}
        aria-label={fillTemplate(t.potatoPassLabel, { name: holder })}
        className="h-[168px] w-full shrink-0 rounded-[26px] text-[46px] font-bold"
        style={{ backgroundColor: GAME_THEME.bg, color: GAME_THEME.text }}
      >
        {t.potatoPass}
      </button>
    </div>
  );
}
