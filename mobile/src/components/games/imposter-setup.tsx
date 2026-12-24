import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import { SETUP_ERROR_KEYS, setupSummary, validateSetup, type ImposterSetup } from "@ptracker/shared/imposter";
import { SetupPlayersStep } from "@/components/games/setup-players-step";
import { SetupRulesStep } from "@/components/games/setup-rules-step";
import { PrimaryButton } from "@/components/ui/primary-button";

// The whole setup on one screen: the players, and the rules in one line that opens.
export function ImposterSetupForm({
  value,
  onChange,
  onStart,
}: {
  value: ImposterSetup;
  onChange: (next: ImposterSetup) => void;
  onStart: () => void;
}) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const errors = validateSetup(value);

  return (
    <View className="grow gap-4">
      <View className="flex-row items-baseline justify-between gap-3">
        <Text accessibilityRole="header" className="text-[22px] font-bold leading-7 text-gray-900">
          {t.imposterPlayers}
        </Text>
        <Text className="text-[15px] text-gray-500">{t.imposterPlayerCount.replace("{n}", String(value.players.length))}</Text>
      </View>
      <SetupPlayersStep value={value} onChange={onChange} />

      <View className="rounded-[14px] bg-gray-100 px-4">
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(!open)}
          className="min-h-[52px] flex-row items-center gap-3 py-2">
          <Text className="flex-1 text-[15px] leading-[21px] text-gray-900">{setupSummary(value, t)}</Text>
          <Text className="text-[15px] font-semibold text-[#93C5FD]">{open ? t.close : t.imposterChange}</Text>
        </Pressable>
        {open ? (
          <View className="pb-4 pt-2">
            <SetupRulesStep value={value} onChange={onChange} />
          </View>
        ) : null}
      </View>

      {errors.length > 0 ? (
        <View className="gap-1" accessibilityRole="alert" accessibilityLiveRegion="polite">
          {errors.map((e) => (
            <Text key={e} className="font-normal text-[15px] text-[#FCD34D]">
              {t[SETUP_ERROR_KEYS[e]]}
            </Text>
          ))}
        </View>
      ) : null}

      <View className="mt-auto">
        <PrimaryButton label={t.imposterStart} onPress={onStart} disabled={errors.length > 0} />
      </View>
    </View>
  );
}
