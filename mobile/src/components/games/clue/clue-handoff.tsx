import { Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import { GAME_THEME, fillTemplate } from "@ptracker/shared/clue-game";
import { GameButton } from "@/components/games/game-button";

// Seen by the whole table, the guesser too: render it on the guesser's colour, never with the word.
export function ClueHandoff({
  guesser,
  next,
  round,
  total,
  score,
  onBegin,
}: {
  guesser: string;
  /** The first clue giver, who takes the phone. */
  next: string;
  /** 1-based. */
  round: number;
  total: number;
  score: number;
  onBegin: () => void;
}) {
  const { t } = useLang();
  const ink = { color: GAME_THEME.ink };

  return (
    <View className="flex-1 gap-4">
      <Text className="mt-auto text-center text-[15px] font-semibold" style={ink}>
        {fillTemplate(t.clueRound, { n: String(round), total: String(total) })} ·{" "}
        {fillTemplate(t.clueScoreSoFar, { n: String(score) })}
      </Text>
      <Text className="text-center text-[32px] font-bold leading-10" style={ink}>
        {fillTemplate(t.clueGuesses, { name: guesser })}
      </Text>
      <Text className="text-center text-lg font-semibold" style={ink}>
        {fillTemplate(t.clueDontLook, { name: guesser, next })}
      </Text>
      <View className="mt-auto">
        <GameButton label={t.clueBegin} onPress={onBegin} />
      </View>
    </View>
  );
}
