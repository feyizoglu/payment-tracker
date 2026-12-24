import { Pressable, Text, View } from "react-native";

import { GAME_THEME, playerColor } from "@ptracker/shared/wolf-game";

export interface PickOption {
  seat: number;
  enabled: boolean;
}

// Two columns of buttons, one per player in that player's colour. A check mark, not only the
// border, shows the pick.
export function WolfPicker({
  options,
  names,
  selected,
  onPick,
  note,
  fill = false,
}: {
  options: PickOption[];
  names: string[];
  selected: number | null;
  onPick: (seat: number) => void;
  /** A second line under the name, e.g. the role on the narrator's screen. */
  note?: (seat: number) => string;
  /** The buttons grow to fill the screen. */
  fill?: boolean;
}) {
  const rows = Array.from({ length: Math.ceil(options.length / 2) }, (_, i) => options.slice(i * 2, i * 2 + 2));
  return (
    <View className={`gap-2.5 ${fill ? "grow" : ""}`}>
      {rows.map((row) => (
        <View key={row[0].seat} className={`flex-row gap-2.5 ${fill ? "min-h-[72px] grow" : "min-h-[60px]"}`}>
          {row.map(({ seat, enabled }) => {
            const chosen = selected === seat;
            return (
              <Pressable
                key={seat}
                accessibilityRole="button"
                accessibilityState={{ disabled: !enabled, selected: chosen }}
                disabled={!enabled}
                onPress={() => onPick(seat)}
                className={`flex-1 items-center justify-center rounded-[18px] p-2 active:opacity-80 ${chosen ? "border-4" : "border-2"} ${enabled ? "" : "opacity-40"}`}
                style={{ backgroundColor: playerColor(seat), borderColor: chosen ? GAME_THEME.text : GAME_THEME.bg }}>
                <Text className="text-center text-xl font-bold" style={{ color: GAME_THEME.ink }}>
                  {`${chosen ? "✓ " : ""}${names[seat]}`}
                </Text>
                {note ? (
                  <Text className="text-center font-normal text-[13px] leading-[18px]" style={{ color: GAME_THEME.ink }}>
                    {note(seat)}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
          {row.length === 1 ? <View className="flex-1 p-2" /> : null}
        </View>
      ))}
    </View>
  );
}
