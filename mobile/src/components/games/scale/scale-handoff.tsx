import { Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import { GAME_THEME, fillTemplate, type WordTeam } from "@ptracker/shared/scale-game";
import { GameButton } from "@/components/games/game-button";
import { WordScores } from "@/components/games/word/word-scores";

// Hands the phone to the clue giver. Render in a GameScreen on the team's colour.
export function ScaleHandoff({
  team,
  giver,
  turn,
  turns,
  teams,
  scores,
  onShow,
}: {
  team: string;
  giver: string;
  /** The team's turn, 1-based. */
  turn: number;
  /** Turns per team. */
  turns: number;
  teams: readonly WordTeam[];
  scores: readonly number[];
  onShow: () => void;
}) {
  const { t } = useLang();
  const ink = { color: GAME_THEME.ink };

  return (
    <View className="flex-1 gap-4">
      <Text className="mt-auto text-center text-[15px] font-semibold" style={ink}>
        {fillTemplate(t.scaleTurnOf, { n: String(turn), total: String(turns) })}
      </Text>
      <Text className="text-center text-[32px] font-bold leading-10" style={ink}>
        {fillTemplate(t.scaleGives, { team, name: giver })}
      </Text>
      <Text className="text-center text-base" style={ink}>
        {fillTemplate(t.scaleOnlyLooks, { name: giver })}
      </Text>
      <WordScores teams={teams} scores={scores} />
      <View className="mt-auto">
        <GameButton label={t.scaleShowTarget} onPress={onShow} />
      </View>
    </View>
  );
}
