import { Pressable, Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import {
  WORD_RESULT_KEYS,
  WORD_RESULT_LOOK,
  fillTemplate,
  signedPoints,
  teamColor,
  turnPoints,
  type TurnResult,
  type WordTeam,
} from "@ptracker/shared/word-game";
import { WordScores } from "@/components/games/word/word-scores";
import { PrimaryButton } from "@/components/ui/primary-button";

export function WordSummary({
  team,
  teams,
  scores,
  results,
  outOfWords,
  onNext,
  onEnd,
}: {
  team: number;
  teams: readonly WordTeam[];
  scores: readonly number[];
  results: readonly TurnResult[];
  outOfWords: boolean;
  onNext: () => void;
  onEnd: () => void;
}) {
  const { t } = useLang();
  return (
    <View className="grow gap-4">
      <Text className="pt-3 text-center text-base text-gray-500">{outOfWords ? t.wordNoWordsLeft : t.wordTimeUp}</Text>
      <Text className="-mt-3 text-center text-[28px] font-bold leading-[34px]" style={{ color: teamColor(team) }}>
        {fillTemplate(t.wordTurnPoints, { team: teams[team].name, points: signedPoints(turnPoints(results)) })}
      </Text>
      {results.length > 0 ? (
        <View>
          {results.map((r, i) => {
            const label = t[WORD_RESULT_KEYS[r.result]];
            return (
              <View
                key={i}
                accessible
                accessibilityLabel={`${r.card.word}, ${label}`}
                className="min-h-12 flex-row items-center justify-between gap-3 border-b border-gray-100 py-2">
                <Text className="flex-1 text-[17px] text-gray-900">{r.card.word}</Text>
                <Text className="text-[15px] font-semibold" style={{ color: WORD_RESULT_LOOK[r.result].color }}>
                  {WORD_RESULT_LOOK[r.result].mark} {label}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}
      <View className="mt-auto">
        <WordScores teams={teams} scores={scores} />
      </View>
      <PrimaryButton label={t.wordNext} onPress={onNext} />
      <Pressable accessibilityRole="button" onPress={onEnd} className="min-h-12 items-center justify-center active:opacity-60">
        <Text className="text-center text-[17px] font-semibold text-gray-700">{t.wordEndGame}</Text>
      </Pressable>
    </View>
  );
}
