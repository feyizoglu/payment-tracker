import { Pressable, Text } from "react-native";

import { GAME_THEME } from "@ptracker/shared/imposter";

// The button of the player-coloured screens: fixed dark with light text, so it reads on
// every player colour. Disabled it is only an outline, whose label can say what is missing.
// On the dark screens use PrimaryButton.
export function GameButton({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="min-h-[54px] items-center justify-center rounded-[14px] px-4 py-2 active:opacity-80"
      style={disabled ? { borderWidth: 2, borderColor: GAME_THEME.ink } : { backgroundColor: GAME_THEME.bg }}>
      <Text className="text-center text-[17px] font-semibold" style={{ color: disabled ? GAME_THEME.ink : GAME_THEME.text }}>
        {label}
      </Text>
    </Pressable>
  );
}
