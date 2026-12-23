"use client";

import { localeFor, useLang } from "@/lib/i18n";
import {
  GAME_THEME,
  SETUP_ERROR_KEYS,
  SETUP_STEPS,
  playerColor,
  stepErrors,
  validateSetup,
  type PotatoSetup,
} from "@/lib/hot-potato";
import SetupPlayersStep from "../SetupPlayersStep";
import PotatoRulesStep from "./PotatoRulesStep";
import { action, screen } from "../styles";

// The setup, one step at a time, like the other games'. The step lives in the parent.
export default function PotatoSetupWizard({
  value,
  onChange,
  step,
  onStep,
  onStart,
  quickStart,
}: {
  value: PotatoSetup;
  onChange: (next: PotatoSetup) => void;
  /** Index into SETUP_STEPS. */
  step: number;
  onStep: (step: number) => void;
  onStart: () => void;
  /** A game was played on this device before: offer to skip the remaining steps. */
  quickStart: boolean;
}) {
  const { t, lang } = useLang();
  const locale = localeFor(lang);
  const name = SETUP_STEPS[step];
  const last = step === SETUP_STEPS.length - 1;
  const allErrors = validateSetup(value, locale);
  // The last step shows everything that still blocks Start, whichever step it belongs to.
  const errors = last ? allErrors : stepErrors(value, name, locale);
  const titles = { players: t.imposterPlayers, rules: t.imposterStepRules };

  return (
    <div className={screen}>
      <div className="flex items-center justify-between">
        <h2 className="text-[22px] font-bold leading-7 text-gray-900">{titles[name]}</h2>
        <div
          className="flex gap-1.5"
          role="img"
          aria-label={t.imposterStep.replace("{n}", String(step + 1)).replace("{total}", String(SETUP_STEPS.length))}
        >
          {SETUP_STEPS.map((s, i) => (
            <span key={s} className={`h-2 w-2 rounded-full ${i === step ? "bg-white" : "bg-white/30"}`} />
          ))}
        </div>
      </div>

      {name === "players" && <SetupPlayersStep value={value} onChange={onChange} />}
      {name === "rules" && <PotatoRulesStep value={value} onChange={onChange} />}

      {errors.length > 0 && (
        <ul role="alert" className="space-y-1 rounded-lg bg-amber-50 p-3 text-sm text-amber-700 dark:text-amber-400">
          {errors.map((e) => (
            <li key={e}>{t[SETUP_ERROR_KEYS[e]]}</li>
          ))}
        </ul>
      )}

      <div className="flex gap-3">
        {step > 0 && (
          <button
            type="button"
            onClick={() => onStep(step - 1)}
            className={`${action.outline} flex-1`}
          >
            {t.back}
          </button>
        )}
        {last ? (
          <button type="button" disabled={allErrors.length > 0} onClick={onStart} className={`${action.primary} flex-1`}>
            {t.imposterStart}
          </button>
        ) : (
          <button type="button" disabled={errors.length > 0} onClick={() => onStep(step + 1)} className={`${action.primary} flex-1`}>
            {t.imposterNext}
          </button>
        )}
      </div>

      {step === 0 && quickStart && allErrors.length === 0 && (
        <button
          type="button"
          onClick={onStart}
          className="min-h-[54px] rounded-[14px] text-[17px] font-semibold"
          style={{ backgroundColor: playerColor(2), color: GAME_THEME.ink }}
        >
          {t.imposterQuickStart}
        </button>
      )}
    </div>
  );
}
