import { Pressable, Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import { GAME_THEME, ROLE_NAME_KEYS, playerColor, type GameState } from "@ptracker/shared/wolf-game";
import { PrimaryButton } from "@/components/ui/primary-button";

export function WolfEnd({
  state,
  onPlayAgain,
  onNewGame,
}: {
  state: GameState;
  onPlayAgain: () => void;
  onNewGame: () => void;
}) {
  const { t } = useLang();
  const village = state.winner === "village";
  const ink = { color: GAME_THEME.ink };

  return (
    <View className="grow gap-4">
      <Text className={`pt-3 text-center text-4xl font-bold ${village ? "text-[#6BCB77]" : "text-[#FF6B6B]"}`}>
        {village ? t.wolfVillageWins : t.wolfWolvesWin}
      </Text>
      <View className="gap-2">
        {state.setup.players.map((name, seat) => (
          <View
            key={seat}
            className={`flex-row items-center justify-between min-h-[50px] rounded-[14px] px-4 py-2.5 ${state.alive[seat] ? "" : "opacity-60"}`}
            style={{ backgroundColor: playerColor(seat) }}>
            <Text
              className="text-base font-semibold"
              style={state.alive[seat] ? ink : [ink, { textDecorationLine: "line-through" }]}>
              {name}
            </Text>
            <Text className="text-base" style={ink}>
              {t[ROLE_NAME_KEYS[state.roles[seat]]]}
            </Text>
          </View>
        ))}
      </View>
      <View className="mt-auto">
        <PrimaryButton label={t.wolfPlayAgain} onPress={onPlayAgain} />
      </View>
      <Pressable accessibilityRole="button" onPress={onNewGame} className="min-h-12 items-center justify-center active:opacity-60">
        <Text className="text-center text-[17px] font-semibold text-gray-700">{t.wolfNewGame}</Text>
      </Pressable>
    </View>
  );
}
