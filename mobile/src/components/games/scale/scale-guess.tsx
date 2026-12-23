import { Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import type { ScalePair } from "@ptracker/shared/scale-game";
import { ScaleNeedle } from "@/components/games/scale/scale-needle";
import { ScaleEnds } from "@/components/games/scale/scale-track";
import { PrimaryButton } from "@/components/ui/primary-button";

// The team moves the needle. Render in a GameScreen with `scroll={false}`: a scroll view would
// take the drag.
export function ScaleGuess({
  pair,
  team,
  color,
  needle,
  confirming,
  onMove,
  onLock,
}: {
  pair: ScalePair;
  team: string;
  color: string;
  needle: number;
  /** Lock in was tapped once: the next tap locks the needle. */
  confirming: boolean;
  onMove: (needle: number) => void;
  onLock: () => void;
}) {
  const { t } = useLang();
  return (
    <View className="flex-1 gap-4">
      <View className="my-auto gap-6">
        <View className="gap-1.5">
          <Text className="text-center text-[38px] font-bold leading-[46px]" style={{ color }}>
            {team}
          </Text>
          <Text className="text-center text-base leading-[23px] text-gray-500">{t.scaleGuessHint}</Text>
        </View>
        <View className="gap-1">
          <ScaleEnds pair={pair} />
          <ScaleNeedle value={needle} onMove={onMove} />
        </View>
      </View>
      <PrimaryButton label={confirming ? t.scaleConfirm : t.scaleLockIn} onPress={onLock} />
    </View>
  );
}
