"use client";

import { useLang } from "@/lib/i18n";
import {
  CATEGORY_CHOICES,
  CATEGORY_LABEL_KEYS,
  MAX_IMPOSTERS,
  maxImposters,
  timerChoices,
  type ImposterMode,
  type ImposterSetup,
} from "@/lib/imposter";
import { choice, choiceLabel, choices } from "./styles";

export default function SetupRulesStep({
  value,
  onChange,
}: {
  value: ImposterSetup;
  onChange: (next: ImposterSetup) => void;
}) {
  const { t } = useLang();
  const limit = Math.max(1, maxImposters(value.players.length));
  const set = (patch: Partial<ImposterSetup>) => onChange({ ...value, ...patch });

  return (
    <div className="space-y-4">
      <section className="space-y-2">
        <h3 className={choiceLabel}>{t.imposterCategory}</h3>
        <div className={choices}>
          {CATEGORY_CHOICES.map((c) => (
            <button key={c} type="button" aria-pressed={value.category === c} className={choice(value.category === c)} onClick={() => set({ category: c })}>
              {t[CATEGORY_LABEL_KEYS[c]]}
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <h3 className={choiceLabel}>{t.imposterCount}</h3>
        <div className={choices}>
          {Array.from({ length: MAX_IMPOSTERS }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={value.imposterCount === n}
              disabled={n > limit}
              className={choice(value.imposterCount === n)}
              onClick={() => set({ imposterCount: n })}
            >
              {n}
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <h3 className={choiceLabel}>{t.imposterTimer}</h3>
        <div className={choices}>
          {timerChoices(value.timerMinutes).map((m) => (
            <button key={m} type="button" aria-pressed={value.timerMinutes === m} className={choice(value.timerMinutes === m)} onClick={() => set({ timerMinutes: m })}>
              {m === 0 ? t.imposterTimerOff : t.imposterMinutes.replace("{n}", String(m))}
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <h3 className={choiceLabel}>{t.imposterMode}</h3>
        <div className={choices}>
          {(["no-word", "similar-word"] as ImposterMode[]).map((mode) => (
            <button key={mode} type="button" aria-pressed={value.mode === mode} className={choice(value.mode === mode)} onClick={() => set({ mode })}>
              {mode === "no-word" ? t.imposterModeNoWord : t.imposterModeSimilar}
            </button>
          ))}
        </div>
        {value.mode === "similar-word" && (
          <label className="flex items-center justify-between gap-3 pt-1">
            <span>
              <span className="block text-gray-900">{t.imposterKnowsRole}</span>
              <span className="block text-[13px] text-gray-500">{t.imposterKnowsRoleHint}</span>
            </span>
            <input
              type="checkbox"
              checked={value.imposterKnows}
              onChange={(e) => set({ imposterKnows: e.target.checked })}
              className="h-6 w-6 shrink-0"
            />
          </label>
        )}
      </section>

      <label className="flex min-h-11 items-center justify-between">
        <span className="text-gray-900">{t.imposterVoting}</span>
        <input
          type="checkbox"
          checked={value.voting}
          onChange={(e) => set({ voting: e.target.checked, scoreboard: e.target.checked && value.scoreboard })}
          className="h-6 w-6"
        />
      </label>
      <label className={`flex min-h-11 items-center justify-between ${value.voting ? "" : "opacity-50"}`}>
        <span>
          <span className="block text-gray-900">{t.imposterScoreboard}</span>
          {!value.voting && <span className="block text-[13px] text-gray-500">{t.imposterScoreboardHint}</span>}
        </span>
        <input
          type="checkbox"
          disabled={!value.voting}
          checked={value.scoreboard}
          onChange={(e) => set({ scoreboard: e.target.checked })}
          className="h-6 w-6"
        />
      </label>
    </div>
  );
}
