"use client";

import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n";
import { GAME_THEME, formatCountdown, remainingSeconds } from "@/lib/imposter";
import { action, screen } from "./styles";

export default function ImposterDiscuss({
  starter,
  starterColor,
  timerMinutes,
  voting,
  onFinish,
}: {
  starter: string;
  starterColor: string;
  timerMinutes: number;
  voting: boolean;
  onFinish: () => void;
}) {
  const { t } = useLang();
  const [endsAt] = useState(() => Date.now() + timerMinutes * 60_000);
  const [left, setLeft] = useState(timerMinutes * 60);

  useEffect(() => {
    if (timerMinutes === 0) return;
    const id = setInterval(() => setLeft(remainingSeconds(endsAt, Date.now())), 250);
    return () => clearInterval(id);
  }, [endsAt, timerMinutes]);

  return (
    <div className={`${screen} text-center`}>
      <div className="flex flex-1 flex-col items-center justify-center gap-6">
        <p
          className="max-w-full break-words rounded-[26px] px-6 py-2.5 text-2xl font-bold"
          style={{ backgroundColor: starterColor, color: GAME_THEME.ink }}
        >
          {t.imposterStarts.replace("{name}", () => starter)}
        </p>
        {timerMinutes > 0 && (
          <p
            role="timer"
            className={`font-bold tabular-nums ${left === 0 ? "text-5xl text-[#FF6B6B]" : "text-[76px] leading-[84px] text-gray-900"}`}
          >
            {left === 0 ? t.imposterTimeUp : formatCountdown(left)}
          </p>
        )}
      </div>
      <button type="button" onClick={onFinish} className={action.primary}>
        {voting ? t.imposterGoVote : t.imposterReveal}
      </button>
    </div>
  );
}
