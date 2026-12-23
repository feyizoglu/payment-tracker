import { Pressable, Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import { CLUE_STRIKE_KEYS, clueStrikeReason, fillTemplate, type ClueEntry } from "@ptracker/shared/clue-game";
import { PrimaryButton } from "@/components/ui/primary-button";

// For the clue givers only: the word, every clue and its writer. A press strikes or restores
// a clue; the label says which, not only the line through it.
export function ClueCheck({
  word,
  guesser,
  clues,
  onStrike,
  onDone,
}: {
  word: string;
  guesser: string;
  clues: readonly ClueEntry[];
  onStrike: (index: number) => void;
  onDone: () => void;
}) {
  const { t } = useLang();
  return (
    <View className="grow gap-4">
      <Text className="pt-1 text-center text-base font-semibold text-[#F78FB3]">{fillTemplate(t.clueCheckHint, { name: guesser })}</Text>
      <View className="gap-1">
        <Text className="text-center text-sm text-gray-500">{t.clueTheWord}</Text>
        <Text className="text-center text-[44px] font-bold leading-[52px] text-gray-900">{word}</Text>
      </View>
      <Text className="text-center text-[15px] leading-[21px] text-gray-500">{t.clueCheckIntro}</Text>
      <View className="gap-2.5">
        {clues.map((c, i) => {
          const why = clueStrikeReason(c);
          const reason = why === null ? null : t[CLUE_STRIKE_KEYS[why]];
          const label =
            reason === null
              ? fillTemplate(t.clueKeptLabel, { clue: c.text, name: c.giver })
              : fillTemplate(t.clueStruckLabel, { clue: c.text, name: c.giver, reason });
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={() => onStrike(i)}
              className={`min-h-[68px] flex-row items-center justify-between gap-3 rounded-2xl border px-4 py-2 active:opacity-70 ${
                reason === null ? "border-transparent bg-gray-100" : "border-gray-300"
              }`}>
              <View className="flex-1">
                <Text
                  className={`text-[21px] font-semibold leading-7 ${reason === null ? "text-gray-900" : "text-gray-500"}`}
                  style={reason === null ? undefined : { textDecorationLine: "line-through" }}>
                  {c.text}
                </Text>
                {reason !== null ? <Text className="text-sm leading-[18px] text-[#FCA5A5]">{reason}</Text> : null}
              </View>
              <Text className="text-[15px] text-gray-500">{c.giver}</Text>
            </Pressable>
          );
        })}
      </View>
      <View className="mt-auto">
        <PrimaryButton label={fillTemplate(t.clueToGuess, { name: guesser })} onPress={onDone} />
      </View>
    </View>
  );
}
