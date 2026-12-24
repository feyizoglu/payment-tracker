import { useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { easeOut, monthIndex, monthOfIndex, swipeMonths } from "@/lib/month-swipe";

const SLIDE = { duration: 260, easing: easeOut };
const EDGE = 2; // keeps a neighbour out of sight when the width is not a whole number of pixels

/**
 * The shown month between its two neighbours, which slide in under the finger. Every month keeps
 * its own place on one long strip, so nothing has to jump back once a slide has ended.
 */
export function MonthPager({
  year,
  month,
  heightOf,
  renderMonth,
  onShiftMonth,
}: {
  year: number;
  month: number; // 0-indexed
  heightOf: (year: number, month: number) => number;
  renderMonth: (year: number, month: number) => ReactNode;
  onShiftMonth: (delta: number) => void;
}) {
  const current = monthIndex(year, month);
  const [origin] = useState(current);
  const width = useSharedValue(0);
  const position = useSharedValue(current); // the month in view, in between two while sliding
  const goal = useSharedValue(current); // the month a slide ends on
  const grabbedAt = useSharedValue(0); // how far the strip was from its goal when the finger took it

  // The arrows, a grey day and a reminder change the month from outside.
  useEffect(() => {
    if (goal.get() === current) return;
    const near = Math.abs(goal.get() - current) === 1;
    goal.set(current);
    position.set(near ? withTiming(current, SLIDE) : current);
  }, [current, goal, position]);

  const pan = Gesture.Pan()
    // Only a sideways move, or taps on a day and scrolling the page would be lost.
    .activeOffsetX([-12, 12])
    .failOffsetY([-12, 12])
    .onStart((e) => {
      if (width.get() > 0) grabbedAt.set(position.get() - goal.get() + e.translationX / width.get());
    })
    .onUpdate((e) => {
      if (width.get() === 0) return;
      const dragged = grabbedAt.get() - e.translationX / width.get();
      position.set(goal.get() + Math.max(-1, Math.min(1, dragged)));
    })
    .onEnd((e) => {
      const delta = swipeMonths(e.translationX, e.velocityX, width.get());
      if (delta === 0) return;
      goal.set(goal.get() + delta);
      scheduleOnRN(onShiftMonth, delta);
    })
    // Also after a gesture the system took away.
    .onFinalize(() => {
      if (position.get() !== goal.get()) position.set(withTiming(goal.get(), SLIDE));
    });

  const shown = [current - 1, current, current + 1];
  const heights = shown.map((index) => {
    const at = monthOfIndex(index);
    return heightOf(at.year, at.month);
  });
  const frame = useAnimatedStyle(() => ({ height: interpolate(position.get(), shown, heights, Extrapolation.CLAMP) }));
  const strip = useAnimatedStyle(() => ({ transform: [{ translateX: (origin - position.get()) * width.get() }] }));

  return (
    <GestureHandlerRootView style={{ overflow: "hidden" }}>
      <GestureDetector gesture={pan}>
        <Animated.View style={frame} onLayout={(e) => width.set(e.nativeEvent.layout.width)}>
          <Animated.View style={[{ flex: 1 }, strip]}>
            {shown.map((index) => {
              const at = monthOfIndex(index);
              const hidden = index !== current;
              return (
                <View
                  key={index}
                  style={{ position: "absolute", top: 0, width: "100%", paddingHorizontal: EDGE, left: `${(index - origin) * 100}%` }}
                  pointerEvents={hidden ? "none" : "auto"}
                  accessibilityElementsHidden={hidden}
                  importantForAccessibility={hidden ? "no-hide-descendants" : "auto"}>
                  {renderMonth(at.year, at.month)}
                </View>
              );
            })}
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}
