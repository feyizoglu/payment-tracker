"use client";

import { localeFor, useLang } from "@/lib/i18n";
import {
  GAME_THEME,
  WHO_SETUP_ERROR_KEYS,
  WHO_SETUP_STEPS,
  playerColor,
  validateWhoSetup,
  whoStepErrors,
  type WhoSetup,
} from "@/lib/who-game";
import WhoCardsStep from "./WhoCardsStep";
import WhoPlayersStep from "./WhoPlayersStep";
import WhoRulesStep from "./WhoRulesStep";
import { action, screen } from "../styles";

// The setup, one step at a time, like the other games'. The step lives in the parent.
export default function WhoSetupWizard({
  value,
  onChange,
  poolSize,
  step,
  onStep,
  onStart,
  quickStart,
}: {
  value: WhoSetup;
  onChange: (next: WhoSetup) => void;
  /** How many cards the setup's kinds, region and level give in the app language. */
  poolSize: number;
  /** Index into WHO_SETUP_STEPS. */
  step: number;
  onStep: (step: number) => void;
  onStart: () => void;
  /** A game was played on this device before: offer to skip the remaining steps. */
  quickStart: boolean;
}) {
  const { t, lang } = useLang();
  const locale = localeFor(lang);
  const name = WHO_SETUP_STEPS[step];
  const last = step === WHO_SETUP_STEPS.length - 1;
  const allErrors = validateWhoSetup(value, locale, poolSize);
  // The last step shows everything that still blocks Start, whichever step it belongs to.
  const errors = last ? allErrors : whoStepErrors(value, name, locale, poolSize);
  const titles = { players: t.whoStepPlayers, cards: t.whoStepCards, rules: t.whoStepRules };

  return (
    <div className={screen}>
      <div className="flex items-center justify-between">
        <h2 className="text-[22px] font-bold leading-7 text-gray-900">{titles[name]}</h2>
        <div
          className="flex gap-1.5"
          role="img"
          aria-label={t.wordStep.replace("{n}", String(step + 1)).replace("{total}", String(WHO_SETUP_STEPS.length))}
        >
          {WHO_SETUP_STEPS.map((s, i) => (
            <span key={s} className={`h-2 w-2 rounded-full ${i === step ? "bg-white" : "bg-white/30"}`} />
          ))}
        </div>
      </div>

      {name === "players" && <WhoPlayersStep value={value} onChange={onChange} />}
      {name === "cards" && <WhoCardsStep value={value} onChange={onChange} />}
      {name === "rules" && <WhoRulesStep value={value} onChange={onChange} />}

      {errors.length > 0 && (
        <ul role="alert" className="space-y-1 rounded-lg bg-amber-50 p-3 text-sm text-amber-700 dark:text-amber-400">
          {errors.map((e) => (
            <li key={e}>{t[WHO_SETUP_ERROR_KEYS[e]]}</li>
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
            {t.wordStart}
          </button>
        ) : (
          <button type="button" disabled={errors.length > 0} onClick={() => onStep(step + 1)} className={`${action.primary} flex-1`}>
            {t.wordNext}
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
          {t.wordQuickStart}
        </button>
      )}
    </div>
  );
}
