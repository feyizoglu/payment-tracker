"use client";

import { useLang } from "@/lib/i18n";
import { MAX_TIMER_MINUTES, type NightMode, type WolfSetup } from "@/lib/wolf-game";
import { choice, choiceLabel, choices, screen } from "../styles";

export default function WolfRulesStep({
  value,
  onChange,
}: {
  value: WolfSetup;
  onChange: (next: WolfSetup) => void;
}) {
  const { t } = useLang();
  const set = (patch: Partial<WolfSetup>) => onChange({ ...value, ...patch });

  return (
    <div className={screen}>
      <section className="space-y-2">
        <h3 className={choiceLabel}>{t.wolfNight}</h3>
        <div className={choices}>
          {(["pass", "narrator"] as NightMode[]).map((night) => (
            <button
              key={night}
              type="button"
              aria-pressed={value.night === night}
              className={choice(value.night === night)}
              onClick={() => set({ night })}
            >
              {night === "pass" ? t.wolfNightPass : t.wolfNightNarrator}
            </button>
          ))}
        </div>
        {value.night === "narrator" && <p className="text-xs text-gray-400">{t.wolfNightNarratorHint}</p>}
      </section>

      <label className="block space-y-2">
        <span className={choiceLabel}>{t.imposterTimer}</span>
        <select
          value={value.timerMinutes}
          onChange={(e) => set({ timerMinutes: Number(e.target.value) })}
          className="h-12 w-full rounded-xl border border-gray-400 bg-surface px-3.5 text-gray-900"
        >
          {Array.from({ length: MAX_TIMER_MINUTES + 1 }, (_, m) => (
            <option key={m} value={m}>
              {m === 0 ? t.imposterTimerOff : t.imposterMinutes.replace("{n}", String(m))}
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center justify-between gap-3 rounded-[14px] bg-gray-100 p-4">
        <span className="text-gray-900">{t.wolfShowRoles}</span>
        <input
          type="checkbox"
          checked={value.showRoles}
          onChange={(e) => set({ showRoles: e.target.checked })}
          className="h-5 w-5 shrink-0"
        />
      </label>
    </div>
  );
}
