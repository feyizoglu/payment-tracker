import { Switch, Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import {
  CATEGORY_CHOICES,
  CATEGORY_LABEL_KEYS,
  MAX_IMPOSTERS,
  maxImposters,
  timerChoices,
  type CategoryChoice,
  type ImposterMode,
  type ImposterSetup,
} from "@ptracker/shared/imposter";
import { GameChoice } from "@/components/games/game-choice";

export function SetupRulesStep({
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
    <View className="gap-4">
      <GameChoice
        label={t.imposterCategory}
        value={value.category}
        options={CATEGORY_CHOICES.map((c) => ({ value: c, label: t[CATEGORY_LABEL_KEYS[c]] }))}
        onChange={(category) => set({ category: category as CategoryChoice })}
      />

      <GameChoice
        label={t.imposterCount}
        value={String(value.imposterCount)}
        options={Array.from({ length: MAX_IMPOSTERS }, (_, i) => ({
          value: String(i + 1),
          label: String(i + 1),
          disabled: i + 1 > limit,
        }))}
        onChange={(n) => set({ imposterCount: Number(n) })}
      />

      <GameChoice
        label={t.imposterTimer}
        value={String(value.timerMinutes)}
        options={timerChoices(value.timerMinutes).map((m) => ({
          value: String(m),
          label: m === 0 ? t.imposterTimerOff : t.imposterMinutes.replace("{n}", String(m)),
        }))}
        onChange={(m) => set({ timerMinutes: Number(m) })}
      />

      <GameChoice
        label={t.imposterMode}
        value={value.mode}
        options={[
          { value: "no-word", label: t.imposterModeNoWord },
          { value: "similar-word", label: t.imposterModeSimilar },
        ]}
        onChange={(mode) => set({ mode: mode as ImposterMode })}
      />

      {value.mode === "similar-word" ? (
        <View className="flex-row items-center justify-between gap-3">
          <View className="flex-1">
            <Text className="text-base text-gray-900">{t.imposterKnowsRole}</Text>
            <Text className="text-[13px] leading-[18px] text-gray-500">{t.imposterKnowsRoleHint}</Text>
          </View>
          <Switch value={value.imposterKnows} onValueChange={(imposterKnows) => set({ imposterKnows })} />
        </View>
      ) : null}

      <View className="gap-3">
        <View className="flex-row items-center justify-between">
          <Text className="text-base text-gray-900">{t.imposterVoting}</Text>
          <Switch
            value={value.voting}
            onValueChange={(voting) => set({ voting, scoreboard: voting && value.scoreboard })}
          />
        </View>
        <View className={`flex-row items-center justify-between ${value.voting ? "" : "opacity-50"}`}>
          <View className="flex-1">
            <Text className="text-base text-gray-900">{t.imposterScoreboard}</Text>
            {!value.voting ? <Text className="text-[13px] leading-[18px] text-gray-500">{t.imposterScoreboardHint}</Text> : null}
          </View>
          <Switch
            disabled={!value.voting}
            value={value.scoreboard}
            onValueChange={(scoreboard) => set({ scoreboard })}
          />
        </View>
      </View>
    </View>
  );
}
