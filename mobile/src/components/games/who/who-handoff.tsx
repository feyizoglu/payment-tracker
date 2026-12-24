import { Pressable, Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import { GAME_THEME, fillTemplate } from "@ptracker/shared/who-game";

// Render in a GameScreen with `scroll={false}` on the guesser's (or their team's) colour.
// Start is large: the guesser may tap it with the phone already on their forehead.
export function WhoHandoff({
  guesser,
  team,
  round,
  rounds,
  onStart,
}: {
  guesser: string;
  /** The guesser's team, or null in a solo game. */
  team: string | null;
  round: number;
  rounds: number;
  onStart: () => void;
}) {
  const { t } = useLang();
  const ink = { color: GAME_THEME.ink };
  const title =
    team === null ? fillTemplate(t.whoGuesses, { name: guesser }) : fillTemplate(t.whoTeamGuesses, { team, name: guesser });

  return (
    <View className="flex-1 gap-4">
      <Text className="pt-3 text-center text-[15px] font-semibold" style={ink}>
        {fillTemplate(t.whoRound, { n: String(round), total: String(rounds) })}
      </Text>
      <Text className="text-center text-[32px] font-bold leading-10" style={ink}>
        {title}
      </Text>
      <Text className="text-center font-normal text-[15px] leading-[21px]" style={ink}>
        {t.whoHandoffHint}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={onStart}
        className="min-h-[200px] flex-1 items-center justify-center rounded-[26px] active:opacity-80"
        style={{ backgroundColor: GAME_THEME.bg }}>
        <Text className="text-[40px] font-bold leading-[48px]" style={{ color: GAME_THEME.text }}>
          {t.whoStart}
        </Text>
      </Pressable>
    </View>
  );
}
