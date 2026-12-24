import { Pressable, Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import { GAME_THEME, pickOptions, visitTask, type GameState } from "@ptracker/shared/wolf-game";
import { WolfPicker } from "@/components/games/wolf/wolf-picker";

// The open half of a night visit, on the visitor's colour. The table can see it, so it is the
// same for every role: every living player, all alike (and Nobody on the witch lap), and a tap
// moves on to the held result.
export function WolfChoose({
  state,
  onPick,
}: {
  state: GameState;
  /** null is Nobody. */
  onPick: (seat: number | null) => void;
}) {
  const { t } = useLang();
  const night = state.night;
  if (!night || !visitTask(state)) return null;
  const names = state.setup.players;
  const seat = night.order[night.visit];
  const ink = { color: GAME_THEME.ink };

  return (
    <View className="grow gap-4">
      <View className="gap-0.5 pt-1">
        <Text className="text-center font-normal text-[15px] leading-5" style={ink}>
          {t.wolfVisitTitle.replace("{n}", String(night.number))}
        </Text>
        <Text className="text-center text-[32px] font-bold leading-[38px]" style={ink}>
          {names[seat]}
        </Text>
      </View>
      <Text className="text-center text-lg font-semibold" style={ink}>
        {t.wolfChoosePlayer}
      </Text>
      <WolfPicker options={pickOptions(state)} names={names} selected={null} onPick={onPick} fill />
      {night.lap === "witch" ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => onPick(null)}
          className="min-h-[54px] items-center justify-center rounded-[18px] border-2 active:opacity-80"
          style={{ borderColor: GAME_THEME.bg }}>
          <Text className="text-center text-lg font-bold" style={ink}>
            {t.wolfNobody}
          </Text>
        </Pressable>
      ) : null}
      <Text className="text-center text-sm leading-5" style={ink}>
        {t.wolfSameScreen}
      </Text>
    </View>
  );
}
