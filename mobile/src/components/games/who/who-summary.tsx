import { useEffect, useState } from "react";
import { AccessibilityInfo, Pressable, Text, Vibration, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import {
  WHO_ANSWER_COLORS,
  WHO_RESULT_KEYS,
  WHO_RESULT_MARKS,
  WHO_SUMMARY_LOCK_MS,
  WHO_VIBRATE_MS,
  fillTemplate,
  turnPoints,
  type WhoTurnCard,
} from "@ptracker/shared/who-game";
import { WhoScores } from "@/components/games/who/who-scores";
import { PrimaryButton } from "@/components/ui/primary-button";

// The turn screen is gone once the time is up, so this screen tells the guesser: it vibrates
// and is read out once when it appears. Mount it with `key` per turn.
export function WhoSummary({
  side,
  endedAt,
  results,
  names,
  colors,
  scores,
  onFlip,
  onNext,
}: {
  /** The player or team whose turn it was. */
  side: number;
  /** When the turn ended: the cards and Next open WHO_SUMMARY_LOCK_MS later, as in the game. */
  endedAt: number;
  results: readonly WhoTurnCard[];
  names: readonly string[];
  colors: readonly string[];
  /** Including this turn's points. */
  scores: readonly number[];
  onFlip: (index: number) => void;
  onNext: () => void;
}) {
  const { t } = useLang();
  const timeUp = t.whoTimeUp;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    Vibration.vibrate(WHO_VIBRATE_MS);
  }, []);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(timeUp);
  }, [timeUp]);

  useEffect(() => {
    const id = setTimeout(() => setOpen(true), Math.max(0, endedAt + WHO_SUMMARY_LOCK_MS - Date.now()));
    return () => clearTimeout(id);
  }, [endedAt]);

  return (
    <View className="grow gap-4">
      <Text className="pt-3 text-center text-base text-gray-500">{timeUp}</Text>
      <Text className="-mt-3 text-center text-[28px] font-bold leading-[34px]" style={{ color: colors[side] }}>
        {fillTemplate(t.whoTurnPoints, { name: names[side], n: String(turnPoints(results)) })}
      </Text>
      <Text className="text-center text-[15px] leading-[21px] text-gray-500">{t.whoFlipHint}</Text>
      <View className="gap-2">
        {results.map((r, i) => {
          const label = t[WHO_RESULT_KEYS[r.result]];
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={`${r.card.name}, ${label}`}
              accessibilityState={{ disabled: !open }}
              disabled={!open}
              onPress={() => onFlip(i)}
              className={`flex-row items-center justify-between gap-3 rounded-[14px] bg-gray-100 min-h-[54px] px-4 py-2 ${
                open ? "" : "opacity-60"
              }`}>
              <Text className="flex-1 text-lg font-semibold text-gray-900">{r.card.name}</Text>
              <Text
                className="text-[15px] font-semibold"
                style={{ color: WHO_ANSWER_COLORS[r.result] }}>
                {WHO_RESULT_MARKS[r.result]} {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <WhoScores names={names} colors={colors} scores={scores} />
      <View className="mt-auto">
        <PrimaryButton label={t.whoNext} onPress={onNext} disabled={!open} />
      </View>
    </View>
  );
}
