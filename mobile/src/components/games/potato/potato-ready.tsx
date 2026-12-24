import { Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import { GAME_THEME, fillTemplate } from "@ptracker/shared/hot-potato";
import { GameButton } from "@/components/games/game-button";

// Render on the starter's colour. The task stays hidden until Start lights the fuse.
export function PotatoReady({ name, onStart }: { name: string; onStart: () => void }) {
  const { t } = useLang();

  return (
    <View className="flex-1 gap-4">
      <Text className="mt-auto text-center text-[32px] font-bold leading-10" style={{ color: GAME_THEME.ink }}>
        {fillTemplate(t.potatoStarts, { name })}
      </Text>
      <Text className="text-center font-normal text-[15px] leading-[21px]" style={{ color: GAME_THEME.ink }}>
        {t.potatoReadyHint}
      </Text>
      <View className="mt-auto">
        <GameButton label={t.potatoStart} onPress={onStart} />
      </View>
    </View>
  );
}
