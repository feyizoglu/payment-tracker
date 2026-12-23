import { Pressable, Text, View } from "react-native";

import { localeFor, useLang } from "@ptracker/shared/i18n";
import {
  GAME_THEME,
  SCALE_SETUP_ERROR_KEYS,
  SCALE_SETUP_STEPS,
  fillTemplate,
  playerColor,
  scaleStepErrors,
  validateScaleSetup,
  type ScaleSetup,
} from "@ptracker/shared/scale-game";
import { ScaleRulesStep } from "@/components/games/scale/scale-rules-step";
import { ScaleTeamsStep } from "@/components/games/scale/scale-teams-step";
import { PrimaryButton } from "@/components/ui/primary-button";

// The setup, one step at a time, like the other games'. The step lives in the parent.
export function ScaleSetupWizard({
  value,
  onChange,
  step,
  onStep,
  onStart,
  quickStart,
}: {
  value: ScaleSetup;
  onChange: (next: ScaleSetup) => void;
  /** Index into SCALE_SETUP_STEPS. */
  step: number;
  onStep: (step: number) => void;
  onStart: () => void;
  /** A game was played on this device before: offer to skip the remaining steps. */
  quickStart: boolean;
}) {
  const { t, lang } = useLang();
  const locale = localeFor(lang);
  const name = SCALE_SETUP_STEPS[step];
  const last = step === SCALE_SETUP_STEPS.length - 1;
  const allErrors = validateScaleSetup(value, locale);
  // The last step shows everything that still blocks Start, whichever step it belongs to.
  const errors = last ? allErrors : scaleStepErrors(value, name, locale);
  const titles = { teams: t.wordStepTeams, rules: t.wordStepRules };

  return (
    <View className="grow gap-5">
      <View className="flex-row items-center justify-between">
        <Text accessibilityRole="header" className="text-[22px] font-bold leading-7 text-gray-900">{titles[name]}</Text>
        <View
          className="flex-row gap-1.5"
          accessible
          accessibilityLabel={fillTemplate(t.wordStep, { n: String(step + 1), total: String(SCALE_SETUP_STEPS.length) })}>
          {SCALE_SETUP_STEPS.map((s, i) => (
            <View
              key={s}
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: GAME_THEME.text, opacity: i === step ? 1 : 0.3 }}
            />
          ))}
        </View>
      </View>

      {name === "teams" ? <ScaleTeamsStep value={value} onChange={onChange} /> : null}
      {name === "rules" ? <ScaleRulesStep value={value} onChange={onChange} /> : null}

      {errors.length > 0 ? (
        <View className="gap-1 rounded-lg bg-amber-50 p-3" accessibilityRole="alert" accessibilityLiveRegion="polite">
          {errors.map((e) => (
            <Text key={e} className="text-sm text-amber-700">
              {t[SCALE_SETUP_ERROR_KEYS[e]]}
            </Text>
          ))}
        </View>
      ) : null}

      <View className="mt-auto flex-row items-center gap-3">
        {step > 0 ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => onStep(step - 1)}
            className="min-h-[52px] flex-1 items-center justify-center rounded-xl border border-gray-300 active:opacity-60">
            <Text className="text-center text-base font-semibold text-gray-700">{t.back}</Text>
          </Pressable>
        ) : null}
        <View className="flex-1">
          {last ? (
            <PrimaryButton label={t.wordStart} onPress={onStart} disabled={allErrors.length > 0} />
          ) : (
            <PrimaryButton label={t.wordNext} onPress={() => onStep(step + 1)} disabled={errors.length > 0} />
          )}
        </View>
      </View>

      {step === 0 && quickStart && allErrors.length === 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={onStart}
          className="rounded-lg py-3.5"
          style={{ backgroundColor: playerColor(2) }}>
          <Text className="text-center text-base font-semibold" style={{ color: GAME_THEME.ink }}>
            {t.wordQuickStart}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
