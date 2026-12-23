import { Pressable, Text, TextInput, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import { GAME_THEME, MAX_PLAYERS, playerColor } from "@ptracker/shared/imposter";

// Any game's setup with a player list: Imposter's and Wolf Night's.
export function SetupPlayersStep<S extends { players: string[] }>({
  value,
  onChange,
  max = MAX_PLAYERS,
}: {
  value: S;
  onChange: (next: S) => void;
  /** The most players the game takes; Add is disabled there. */
  max?: number;
}) {
  const { t } = useLang();
  const setPlayers = (players: string[]) => onChange({ ...value, players });
  const full = value.players.length >= max;

  return (
    <View className="gap-2">
      {value.players.map((name, i) => (
        <View key={i} className="flex-row items-center rounded-[14px]" style={{ backgroundColor: playerColor(i) }}>
          <TextInput
            className="h-[50px] flex-1 px-4 py-0 text-lg font-semibold"
            style={{ color: GAME_THEME.ink }}
            value={name}
            onChangeText={(next) => setPlayers(value.players.map((p, j) => (j === i ? next : p)))}
            accessibilityLabel={t.imposterPlayerName}
            placeholder={t.imposterPlayerName}
            placeholderTextColor="rgba(17, 24, 39, 0.45)"
          />
          <Pressable
            onPress={() => setPlayers(value.players.filter((_, j) => j !== i))}
            accessibilityRole="button"
            accessibilityLabel={t.imposterRemovePlayer}
            className="h-12 w-12 items-center justify-center active:opacity-60">
            <Text className="text-lg font-semibold" style={{ color: GAME_THEME.ink }}>
              ✕
            </Text>
          </Pressable>
        </View>
      ))}
      <Pressable
        disabled={full}
        accessibilityRole="button"
        accessibilityState={{ disabled: full }}
        onPress={() => setPlayers([...value.players, ""])}
        className={`min-h-[50px] items-center justify-center rounded-[14px] border border-dashed border-[#6B7280] ${full ? "opacity-50" : ""}`}>
        <Text className="text-center text-base font-medium text-gray-700">{t.imposterAddPlayer}</Text>
      </Pressable>
    </View>
  );
}
