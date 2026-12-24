import { Text, View } from "react-native";

import { GAME_THEME } from "@ptracker/shared/clue-game";
import { GameButton } from "@/components/games/game-button";
import { PrimaryButton } from "@/components/ui/primary-button";

// The screen before a secret one: it names who may look and shows nothing secret itself.
export function ClueGate({
  title,
  hint,
  label,
  onReveal,
  onColor = false,
}: {
  title: string;
  hint: string;
  label: string;
  onReveal: () => void;
  /** Rendered on a player's colour: dark text and the game's dark button. */
  onColor?: boolean;
}) {
  const ink = onColor ? { color: GAME_THEME.ink } : undefined;
  return (
    <View className="grow gap-4">
      <View className="my-auto gap-2">
        <Text className={`text-center text-[32px] font-bold leading-10 ${onColor ? "" : "text-gray-900"}`} style={ink}>
          {title}
        </Text>
        <Text className={`text-center font-normal text-[15px] leading-[21px] ${onColor ? "" : "text-gray-500"}`} style={ink}>
          {hint}
        </Text>
      </View>
      {onColor ? <GameButton label={label} onPress={onReveal} /> : <PrimaryButton label={label} onPress={onReveal} />}
    </View>
  );
}
