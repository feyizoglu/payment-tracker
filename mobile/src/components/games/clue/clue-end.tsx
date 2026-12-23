import { Pressable, Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import {
  CLUE_OUTCOME_KEYS,
  CLUE_OUTCOME_LOOK,
  clueRating,
  clueScore,
  fillTemplate,
  type ClueRoundResult,
} from "@ptracker/shared/clue-game";
import { PrimaryButton } from "@/components/ui/primary-button";

export function ClueEnd({
  results,
  onPlayAgain,
  onNewGame,
}: {
  results: readonly ClueRoundResult[];
  onPlayAgain: () => void;
  onNewGame: () => void;
}) {
  const { t } = useLang();
  const score = clueScore(results);
  const total = results.length;

  return (
    <View className="grow gap-4">
      <Text className="pt-3 text-center text-[52px] font-bold leading-[60px] text-gray-900">
        {fillTemplate(t.clueEndScore, { n: String(score), total: String(total) })}
      </Text>
      <Text className="text-center text-lg font-semibold text-gray-900">{t[clueRating(score, total)]}</Text>
      <Text className="text-center text-sm font-medium text-gray-500">{t.clueWords}</Text>
      <View className="gap-2">
        {results.map((r, i) => {
          const look = CLUE_OUTCOME_LOOK[r.outcome];
          return (
            <View
              key={i}
              className="flex-row items-center justify-between gap-3 rounded-[14px] bg-gray-100 px-4 py-3">
              <Text className="flex-1 text-base text-gray-900">{r.word.word}</Text>
              <Text className="text-sm font-semibold" style={{ color: look.color }}>
                {`${look.mark} ${t[CLUE_OUTCOME_KEYS[r.outcome]]}`}
              </Text>
            </View>
          );
        })}
      </View>
      <View className="mt-auto">
        <PrimaryButton label={t.cluePlayAgain} onPress={onPlayAgain} />
      </View>
      <Pressable accessibilityRole="button" onPress={onNewGame} className="min-h-12 items-center justify-center active:opacity-60">
        <Text className="text-center text-[17px] font-semibold text-gray-700">{t.clueNewGame}</Text>
      </Pressable>
    </View>
  );
}
