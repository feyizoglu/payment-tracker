import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Pressable, Text, View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";

import { useLang } from "@ptracker/shared/i18n";
import {
  GAME_THEME,
  WORD_ANSWER_LOOK,
  WORD_COLORS,
  WORD_TIME_UP_MS,
  WORD_WARN_SECONDS,
  fillTemplate,
  formatCountdown,
  remainingSeconds,
  type WordCard,
  type WordMode,
  type WordResult,
} from "@ptracker/shared/word-game";
import { useGameOnScreen } from "@/lib/use-game-on-screen";

// The describer's screen. Render it in a GameScreen with `scroll={false}` on the team's
// colour, mount it with `key` per turn so the clock starts fresh, and pass stable
// `onTimeUp`, `onPause` and `onResume`, or their effects would run again on every render.
export function WordTurn({
  card,
  teamName,
  describer,
  mode,
  endsAt,
  pausedAt,
  passLimit,
  passesLeft,
  onAnswer,
  onTimeUp,
  onPause,
  onResume,
}: {
  card: WordCard;
  teamName: string;
  describer: string;
  mode: WordMode;
  endsAt: number;
  pausedAt: number | null;
  passLimit: number | null;
  passesLeft: number | null;
  onAnswer: (result: WordResult) => void;
  onTimeUp: () => void;
  onPause: () => void;
  onResume: () => void;
}) {
  const { t } = useLang();
  const onScreen = useGameOnScreen();
  const [now, setNow] = useState(() => Date.now());
  // Each stage is read out once, however often the effect runs.
  const announced = useRef<"warn" | "over" | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (onScreen) onResume();
    else onPause();
  }, [onScreen, onPause, onResume]);

  // Back from the background the last tick is old: read the clock again as it starts.
  useEffect(() => setNow(Date.now()), [pausedAt]);

  const left = remainingSeconds(endsAt, pausedAt ?? now);
  const over = left === 0;
  const warn = left <= WORD_WARN_SECONDS;

  useEffect(() => {
    const stage = over ? "over" : warn ? "warn" : null;
    if (!stage || announced.current === stage) return;
    announced.current = stage;
    AccessibilityInfo.announceForAccessibility(
      stage === "over" ? t.wordTimeUp : t.wordSecondsLeft.replace("{n}", String(WORD_WARN_SECONDS))
    );
  }, [over, warn, t]);

  // Off screen the turn cannot end: the reducer refuses it, so this runs again once it is back.
  useEffect(() => {
    if (!over || !onScreen) return;
    const id = setTimeout(onTimeUp, WORD_TIME_UP_MS);
    return () => clearTimeout(id);
  }, [over, onScreen, onTimeUp]);

  const clock = (
    <Text
      accessibilityRole="timer"
      className="text-[34px] font-bold leading-10"
      style={{ color: warn ? WORD_COLORS.warn : GAME_THEME.text, fontVariant: ["tabular-nums"] }}>
      {formatCountdown(left)}
    </Text>
  );

  const answerButton = (result: WordResult, label: string, disabled: boolean, accessibilityLabel = label) => (
    <Pressable
      key={result}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => onAnswer(result)}
      className={`min-h-[72px] flex-1 items-center justify-center rounded-2xl border-2 px-1 active:opacity-80 ${disabled ? "opacity-40" : ""}`}
      style={{ backgroundColor: WORD_ANSWER_LOOK[result].fill, borderColor: GAME_THEME.bg }}>
      <Text className="text-center text-[19px] font-bold" style={{ color: WORD_ANSWER_LOOK[result].text }}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View className="flex-1 gap-4">
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1">
          <Text numberOfLines={1} className="text-lg font-bold leading-6" style={{ color: GAME_THEME.ink }}>
            {teamName}
          </Text>
          <Text numberOfLines={1} className="font-normal text-[15px] leading-5" style={{ color: GAME_THEME.ink }}>
            {fillTemplate(t.wordDescribes, { name: describer })}
          </Text>
        </View>
        <View className="rounded-[26px] px-5 py-1.5" style={{ backgroundColor: GAME_THEME.bg }}>
          {warn && !over ? (
            <Animated.View key={left} entering={ZoomIn.duration(200)}>
              {clock}
            </Animated.View>
          ) : (
            clock
          )}
        </View>
      </View>
      <View
        className="min-h-[260px] flex-1 items-center justify-center gap-5 rounded-[26px] p-5"
        style={{ backgroundColor: GAME_THEME.bg }}>
        {over ? (
          <Text className="text-center text-[42px] font-bold leading-[50px]" style={{ color: GAME_THEME.text }}>
            {t.wordTimeUp}
          </Text>
        ) : (
          <>
            <Text className="text-center text-[42px] font-bold leading-[50px]" style={{ color: GAME_THEME.text }}>
              {card.word}
            </Text>
            {mode === "forbidden" ? (
              <View className="items-center gap-1.5">
                <Text className="font-normal text-[15px]" style={{ color: GAME_THEME.muted }}>
                  {t.wordForbiddenLabel}
                </Text>
                {card.forbidden.map((word) => (
                  <Text key={word} className="text-[23px] font-semibold leading-[30px]" style={{ color: WORD_COLORS.warn }}>
                    {word}
                  </Text>
                ))}
              </View>
            ) : (
              <Text className="text-center text-base" style={{ color: GAME_THEME.muted }}>
                {mode === "mime" ? t.wordNoTalking : t.wordFreeHint}
              </Text>
            )}
          </>
        )}
      </View>
      <View className="flex-row gap-2">
        {answerButton("foul", t.wordFoul, over)}
        {passLimit === 0
          ? null
          : answerButton(
              "pass",
              passesLeft === null ? t.wordPass : `${t.wordPass} (${passesLeft})`,
              over || passesLeft === 0,
              passesLeft === null ? t.wordPass : t.wordPassesLeft.replace("{n}", String(passesLeft))
            )}
        {answerButton("correct", t.wordCorrect, over)}
      </View>
    </View>
  );
}
