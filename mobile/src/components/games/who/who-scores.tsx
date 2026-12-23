import { Text, View } from "react-native";

import { GAME_THEME } from "@ptracker/shared/who-game";

// The side's colour fills its tile, for players or teams.
export function WhoScores({
  names,
  colors,
  scores,
}: {
  names: readonly string[];
  colors: readonly string[];
  scores: readonly number[];
}) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {names.map((name, i) => (
        <View
          key={i}
          className="grow basis-[45%] flex-row items-center justify-between gap-2 rounded-[14px] border-2 px-4 py-2.5"
          style={{ backgroundColor: colors[i], borderColor: GAME_THEME.bg }}>
          <Text numberOfLines={1} className="flex-1 text-base font-semibold" style={{ color: GAME_THEME.ink }}>
            {name}
          </Text>
          <Text className="text-[26px] font-bold leading-8" style={{ color: GAME_THEME.ink }}>
            {scores[i]}
          </Text>
        </View>
      ))}
    </View>
  );
}
