import { Text, View } from "react-native";

/** The height of the strip over a drawn game; the game itself starts under it. */
export const SOLO_HUD = 68;

/** The score on the left and a small note on the right while a game runs. */
export function SoloHud({ main, side, ink }: { main: string; side: string; ink: string }) {
  return (
    <View
      testID="hud"
      pointerEvents="none"
      className="absolute left-0 right-0 top-0 flex-row items-center justify-between gap-3 px-4"
      style={{ height: SOLO_HUD }}>
      <Text className="font-bold text-[44px] leading-[52px]" style={{ color: ink }}>
        {main}
      </Text>
      <Text className="font-semibold text-[15px]" style={{ color: ink }}>
        {side}
      </Text>
    </View>
  );
}
