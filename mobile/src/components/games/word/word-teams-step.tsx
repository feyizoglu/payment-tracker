import { Pressable, Text, TextInput, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import { GAME_THEME, WORD_MAX_TEAM, shuffleTeams, teamColor, type WordSetup, type WordTeam } from "@ptracker/shared/word-game";

const placeholder = "rgba(17, 24, 39, 0.45)";

export function WordTeamsStep({
  value,
  onChange,
}: {
  value: WordSetup;
  onChange: (next: WordSetup) => void;
}) {
  const { t } = useLang();
  const setTeam = (i: number, team: WordTeam) =>
    onChange({ ...value, teams: value.teams.map((x, j) => (j === i ? team : x)) as [WordTeam, WordTeam] });

  return (
    <View className="gap-4">
      {value.teams.map((team, i) => {
        const full = team.players.length >= WORD_MAX_TEAM;
        return (
          <View key={i} className="gap-2 rounded-[18px] p-3" style={{ backgroundColor: teamColor(i) }}>
            <TextInput
              className="h-11 px-1.5 py-0 text-xl font-bold"
              style={{ color: GAME_THEME.ink }}
              value={team.name}
              onChangeText={(name) => setTeam(i, { ...team, name })}
              accessibilityLabel={t.wordTeamName}
              placeholder={t.wordTeamName}
              placeholderTextColor={placeholder}
            />
            {team.players.map((name, p) => (
              <View
                key={p}
                className="flex-row items-center rounded-xl pl-3.5"
                style={{ backgroundColor: "rgba(255, 255, 255, 0.35)" }}>
                <TextInput
                  className="h-11 flex-1 py-0 text-lg font-semibold"
                  style={{ color: GAME_THEME.ink }}
                  value={name}
                  onChangeText={(next) =>
                    setTeam(i, { ...team, players: team.players.map((x, j) => (j === p ? next : x)) })
                  }
                  accessibilityLabel={t.wordPlayerName}
                  placeholder={t.wordPlayerName}
                  placeholderTextColor={placeholder}
                />
                <Pressable
                  onPress={() => setTeam(i, { ...team, players: team.players.filter((_, j) => j !== p) })}
                  accessibilityRole="button"
                  accessibilityLabel={t.wordRemovePlayer}
                  className="h-11 w-11 items-center justify-center active:opacity-60">
                  <Text className="text-lg" style={{ color: GAME_THEME.ink }}>
                    ✕
                  </Text>
                </Pressable>
              </View>
            ))}
            <Pressable
              disabled={full}
              accessibilityRole="button"
              accessibilityState={{ disabled: full }}
              onPress={() => setTeam(i, { ...team, players: [...team.players, ""] })}
              className={`min-h-11 items-center justify-center rounded-xl border border-dashed ${full ? "opacity-50" : ""}`}
              style={{ borderColor: "rgba(17, 24, 39, 0.4)" }}>
              <Text className="text-center text-[15px] font-semibold" style={{ color: GAME_THEME.ink }}>
                + {t.wordAddPlayer}
              </Text>
            </Pressable>
          </View>
        );
      })}
      <Pressable
        accessibilityRole="button"
        onPress={() => onChange(shuffleTeams(value, Math.random))}
        className="min-h-[52px] items-center justify-center rounded-xl border border-gray-300 active:opacity-60">
        <Text className="text-center text-base font-semibold text-gray-700">{t.wordShuffle}</Text>
      </Pressable>
    </View>
  );
}
