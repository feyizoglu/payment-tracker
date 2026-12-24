import { Pressable, Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import { GAME_THEME, fillTemplate, type WordTeam } from "@ptracker/shared/word-game";
import { GameButton } from "@/components/games/game-button";
import { WordScores } from "@/components/games/word/word-scores";

// Hands the phone to the next describer. It sits on that team's colour.
export function WordHandoff({
  describer,
  teamName,
  teams,
  scores,
  onBegin,
  onEnd,
}: {
  describer: string;
  teamName: string;
  teams: readonly WordTeam[];
  scores: readonly number[];
  onBegin: () => void;
  onEnd: () => void;
}) {
  const { t } = useLang();
  return (
    <View className="grow gap-4">
      <Text className="mt-auto text-center text-[32px] font-bold leading-10" style={{ color: GAME_THEME.ink }}>
        {fillTemplate(t.wordGiveTo, { name: describer, team: teamName })}
      </Text>
      <Text className="text-center font-normal text-[15px] leading-[21px]" style={{ color: GAME_THEME.ink }}>
        {t.wordHandoffHint}
      </Text>
      <WordScores teams={teams} scores={scores} />
      <View className="mt-auto">
        <GameButton label={t.wordBegin} onPress={onBegin} />
      </View>
      <Pressable accessibilityRole="button" onPress={onEnd} className="min-h-12 items-center justify-center active:opacity-60">
        <Text className="text-center text-[17px] font-semibold" style={{ color: GAME_THEME.ink }}>
          {t.wordEndGame}
        </Text>
      </Pressable>
    </View>
  );
}
