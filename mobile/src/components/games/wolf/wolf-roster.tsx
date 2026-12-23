import { Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import { GAME_THEME, ROLE_NAME_KEYS, playerColor, type GameState } from "@ptracker/shared/wolf-game";
import { GameButton } from "@/components/games/game-button";

// The narrator's list of every player's role, shown once after the deal on the narrator's grey.
export function WolfRoster({ state, onStart }: { state: GameState; onStart: () => void }) {
  const { t } = useLang();
  const ink = { color: GAME_THEME.ink };
  return (
    <View className="grow gap-4">
      <Text className="pt-2 text-center text-[26px] font-bold leading-8" style={ink}>
        {t.wolfAllRoles}
      </Text>
      <View className="gap-2">
        {state.setup.players.map((name, seat) => (
          <View
            key={seat}
            className="flex-row items-center justify-between min-h-[50px] rounded-[14px] px-4 py-2.5"
            style={{ backgroundColor: playerColor(seat) }}>
            <Text className="text-base font-semibold" style={ink}>
              {name}
            </Text>
            <Text className="text-base" style={ink}>
              {t[ROLE_NAME_KEYS[state.roles[seat]]]}
            </Text>
          </View>
        ))}
      </View>
      <View className="mt-auto">
        <GameButton label={t.wolfStartNight} onPress={onStart} />
      </View>
    </View>
  );
}
