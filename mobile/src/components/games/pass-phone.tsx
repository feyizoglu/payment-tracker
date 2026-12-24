import type { ReactNode } from "react";
import { Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import { GAME_THEME } from "@ptracker/shared/imposter";
import { GameButton } from "@/components/games/game-button";

// The hand-over screen of the secret vote: the ballot only appears after the named player
// presses the button. It sits on that player's colour, so it sets no themed colours.
export function PassPhone({
  name,
  revealed,
  revealLabel,
  onReveal,
  children,
}: {
  name: string;
  revealed: boolean;
  revealLabel: string;
  onReveal: () => void;
  children: ReactNode;
}) {
  const { t } = useLang();
  if (revealed) return <View className="grow gap-4">{children}</View>;
  return (
    <View className="grow gap-4">
      <View className="my-auto gap-2">
        <Text className="text-center text-[32px] font-bold leading-10" style={{ color: GAME_THEME.ink }}>
          {t.imposterPassTo.replace("{name}", () => name)}
        </Text>
        <Text className="text-center font-normal text-[15px] leading-[21px]" style={{ color: GAME_THEME.ink }}>
          {t.imposterPassHint}
        </Text>
      </View>
      <GameButton label={revealLabel} onPress={onReveal} />
    </View>
  );
}
