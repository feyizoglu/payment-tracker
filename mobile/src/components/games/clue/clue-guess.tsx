import { Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import {
  CLUE_ANSWER_KEYS,
  CLUE_OUTCOMES,
  CLUE_OUTCOME_LOOK,
  GAME_THEME,
  fillTemplate,
  type ClueOutcome,
} from "@ptracker/shared/clue-game";
import { GameButton } from "@/components/games/game-button";

// The guesser's screen, on their colour: the surviving clues only, never the word or the
// writers. With no clue left the word can only be passed.
export function ClueGuess({
  guesser,
  clues,
  onAnswer,
}: {
  guesser: string;
  clues: readonly string[];
  onAnswer: (outcome: ClueOutcome) => void;
}) {
  const { t } = useLang();
  const ink = { color: GAME_THEME.ink };
  const none = clues.length === 0;
  const answers: readonly ClueOutcome[] = none ? ["passed"] : CLUE_OUTCOMES;

  return (
    <View className="grow gap-4">
      <Text className="pt-2 text-center text-2xl font-bold leading-[31px]" style={ink}>
        {fillTemplate(t.clueGuessHint, { name: guesser })}
      </Text>
      {none ? (
        <Text className="my-auto text-center text-lg" style={ink}>
          {t.clueNoClues}
        </Text>
      ) : (
        <View className="my-auto gap-3">
          {clues.map((clue, i) => (
            <View key={i} className="rounded-[18px] p-[18px]" style={{ backgroundColor: "#FFFFFF" }}>
              <Text className="text-center text-[30px] font-bold leading-9" style={ink}>
                {clue}
              </Text>
            </View>
          ))}
        </View>
      )}
      <View className="flex-row gap-2">
        {answers.map((outcome) => (
          <View key={outcome} className="flex-1">
            <GameButton label={`${CLUE_OUTCOME_LOOK[outcome].mark} ${t[CLUE_ANSWER_KEYS[outcome]]}`} onPress={() => onAnswer(outcome)} />
          </View>
        ))}
      </View>
    </View>
  );
}
