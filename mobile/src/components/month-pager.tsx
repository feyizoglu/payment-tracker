import { useEffect, useRef, useState, type ReactNode } from "react";
import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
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
  header,
  heightOf,
  renderMonth,
  onShiftMonth,
}: {
  year: number;
  month: number; // 0-indexed
  header: ReactNode; // stays in place above the months, and can be swiped too
  heightOf: (year: number, month: number) => number;
  renderMonth: (year: number, month: number) => ReactNode;
  onShiftMonth: (delta: number) => void;
}) {
  const current = monthIndex(year, month);
  const [origin] = useState(current);
  const width = useSharedValue(0);
  const position = useSharedValue(current); // the month in view, in between two while sliding
  const goal = useSharedValue(current); // the month a slide ends on
  const touchedAt = useSharedValue(0); // where on the screen the finger came down
  const grabbedAt = useSharedValue(0); // how far the strip was from its goal when the finger took it

  // A swipe moves the strip at once and tells the owner of the month, which answers with a redraw.
  // `asked` counts the swipes told, `answered` those that the drawn month takes into account: both
  // state changes of one swipe are always drawn together.
  const asked = useRef(0);
  const [answered, setAnswered] = useState(0);
  const target = useRef(current); // the month the strip is on or on its way to, as far as this thread knows
  const redirected = useRef(false);

  function slideTo(index: number, from = position.get()) {
    goal.set(index);
    position.set(from);
    position.set(withTiming(index, SLIDE));
  }

  function shift(delta: number) {
    asked.current += 1;
    target.current += delta;
    // The strip was sent elsewhere while this swipe was on its way here.
    if (redirected.current) slideTo(target.current);
    redirected.current = false;
    setAnswered(asked.current);
    onShiftMonth(delta);
  }

  // The arrows, a grey day and a reminder change the month from outside.
  useEffect(() => {
    if (answered !== asked.current || target.current === current) return;
    const near = Math.abs(target.current - current) === 1;
    target.current = current;
    redirected.current = true;
    if (near) {
      // Only the neighbours are drawn, so a slide cannot start from further away.
      slideTo(current, Math.max(current - 1, Math.min(current + 1, position.get())));
    } else {
      goal.set(current);
      position.set(current);
    }
  });

  const pan = Gesture.Pan()
    // Only a sideways move, or taps on a day and scrolling the page would be lost.
    .maxPointers(1)
    .activeOffsetX([-16, 16])
    .failOffsetY([-12, 12])
    .onBegin((e) => touchedAt.set(e.absoluteX))
    .onStart((e) => {
      if (width.get() > 0) grabbedAt.set(position.get() - goal.get() + e.translationX / width.get());
    })
    .onUpdate((e) => {
      if (width.get() === 0) return;
      const dragged = grabbedAt.get() - e.translationX / width.get();
      position.set(goal.get() + Math.max(-1, Math.min(1, dragged)));
    })
    .onEnd((e, success) => {
      if (!success) return;
      const delta = swipeMonths(e.absoluteX - touchedAt.get(), e.velocityX, width.get());
      if (delta === 0) return;
      goal.set(goal.get() + delta);
      scheduleOnRN(shift, delta);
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
    <GestureDetector gesture={pan}>
      <View style={{ overflow: "hidden" }}>
        {header}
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
      </View>
    </GestureDetector>
  );
}
