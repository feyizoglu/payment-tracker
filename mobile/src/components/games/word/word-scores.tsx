import { Text, View } from "react-native";

import { GAME_THEME, teamColor, type WordTeam } from "@ptracker/shared/word-game";

// The team's colour fills its tile; the dark border keeps it apart on that same colour.
export function WordScores({ teams, scores }: { teams: readonly WordTeam[]; scores: readonly number[] }) {
  return (
    <View className="flex-row gap-2">
      {teams.map((team, i) => (
        <View
          key={i}
          className="flex-1 flex-row items-center justify-between gap-2 rounded-[14px] border-2 px-4 py-2.5"
          style={{ backgroundColor: teamColor(i), borderColor: GAME_THEME.bg }}>
          <Text numberOfLines={1} className="flex-1 text-base font-semibold" style={{ color: GAME_THEME.ink }}>
            {team.name}
          </Text>
          <Text className="text-[26px] font-bold leading-8" style={{ color: GAME_THEME.ink }}>
            {scores[i]}
          </Text>
        </View>
      ))}
    </View>
  );
}
