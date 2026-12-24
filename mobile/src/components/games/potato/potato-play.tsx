import { useEffect, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import { GAME_THEME, fillTemplate, fuseStage } from "@ptracker/shared/hot-potato";
import { useGameOnScreen } from "@/lib/use-game-on-screen";

const TICK_MS = 200;
/** Half a pulse, in ms: the glow comes up, then goes down again. */
const PULSE_HALF_MS = { pulse: 500, fast: 250 } as const;

// The holder's screen. Render it in a GameScreen with `scroll={false}` on the holder's colour.
// It only asks the game to check the fuse; the game decides when it goes off. Pass stable
// callbacks, or the timer and the listener restart on every render.
export function PotatoPlay({
  holder,
  task,
  fuseMs,
  burntMs,
  litAt,
  onPass,
  onTick,
  onPause,
  onResume,
}: {
  holder: string;
  task: string;
  fuseMs: number;
  burntMs: number;
  litAt: number | null;
  onPass: () => void;
  onTick: () => void;
  onPause: () => void;
  onResume: () => void;
}) {
  const { t } = useLang();
  const onScreen = useGameOnScreen();
  const [now, setNow] = useState(() => Date.now());
  const [glow] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
      onTick();
    }, TICK_MS);
    return () => clearInterval(id);
  }, [onTick]);

  // Nobody explodes while the game is off screen (see useGameOnScreen).
  useEffect(() => {
    if (onScreen) onResume();
    else onPause();
  }, [onScreen, onPause, onResume]);

  const stage = fuseStage({ fuseMs, burntMs, litAt }, now);

  useEffect(() => {
    if (stage === "calm") return;
    const half = PULSE_HALF_MS[stage];
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 1, duration: half, useNativeDriver: true }),
        Animated.timing(glow, { toValue: 0, duration: half, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
      glow.setValue(0);
    };
  }, [stage, glow]);

  return (
    <View className="flex-1 gap-4">
      {stage === "calm" ? null : (
        <Animated.View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            StyleSheet.absoluteFill,
            {
              pointerEvents: "none",
              borderRadius: 24,
              backgroundColor: "#FFFFFF",
              opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0, 0.4] }),
            },
          ]}
        />
      )}
      <Text className="pt-1 text-center text-[32px] font-bold leading-[38px]" style={{ color: GAME_THEME.ink }}>
        {holder}
      </Text>
      <View
        className="min-h-[200px] flex-1 items-center justify-center rounded-[26px] p-6"
        style={{ backgroundColor: GAME_THEME.bg }}>
        <Text className="text-center text-4xl font-bold leading-[44px]" style={{ color: GAME_THEME.text }}>
          {task}
        </Text>
      </View>
      <Text className="text-center font-normal text-[15px] leading-[21px]" style={{ color: GAME_THEME.ink }}>
        {t.potatoSayDifferent}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={fillTemplate(t.potatoPassLabel, { name: holder })}
        onPress={onPass}
        className="h-[168px] items-center justify-center rounded-[26px] active:opacity-80"
        style={{ backgroundColor: GAME_THEME.bg }}>
        <Text className="text-[46px] font-bold leading-[54px]" style={{ color: GAME_THEME.text }}>
          {t.potatoPass}
        </Text>
      </Pressable>
    </View>
  );
}
