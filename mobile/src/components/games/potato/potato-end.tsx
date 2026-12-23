import { Pressable, Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import { GAME_THEME, fillTemplate, playerColor } from "@ptracker/shared/hot-potato";
import { PrimaryButton } from "@/components/ui/primary-button";

export function PotatoEnd({
  players,
  winner,
  outOrder,
  onPlayAgain,
  onNewGame,
}: {
  players: string[];
  winner: number;
  /** Seats in the order they went out. */
  outOrder: number[];
  onPlayAgain: () => void;
  onNewGame: () => void;
}) {
  const { t } = useLang();
  const ink = { color: GAME_THEME.ink };

  return (
    <View className="grow gap-4">
      <View className="rounded-2xl px-4 py-6" style={{ backgroundColor: playerColor(winner) }}>
        <Text className="text-center text-4xl font-bold" style={ink}>
          {fillTemplate(t.potatoWins, { name: players[winner] })}
        </Text>
      </View>
      <View className="gap-2">
        <Text className="text-sm font-medium text-gray-500">{t.potatoOutOrder}</Text>
        {outOrder.map((seat, i) => (
          <View key={seat} className="min-h-[50px] rounded-[14px] px-4 py-2.5" style={{ backgroundColor: playerColor(seat) }}>
            <Text className="text-base font-semibold" style={ink}>
              {i + 1}. {players[seat]}
            </Text>
          </View>
        ))}
      </View>
      <View className="mt-auto">
        <PrimaryButton label={t.potatoPlayAgain} onPress={onPlayAgain} />
      </View>
      <Pressable accessibilityRole="button" onPress={onNewGame} className="min-h-12 items-center justify-center active:opacity-60">
        <Text className="text-center text-[17px] font-semibold text-gray-700">{t.potatoNewGame}</Text>
      </Pressable>
    </View>
  );
}
