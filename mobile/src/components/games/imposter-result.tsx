import { Pressable, Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import { playerColor, type GameState } from "@ptracker/shared/imposter";
import { PrimaryButton } from "@/components/ui/primary-button";

export function ImposterResult({
  state,
  onNextRound,
  onEnd,
}: {
  state: GameState;
  onNextRound: () => void;
  onEnd: () => void;
}) {
  const { t } = useLang();
  const { round, outcome, setup, scores } = state;
  if (!round) return null;
  const names = setup.players;
  const accused = outcome?.accused ?? null;
  const [beforeName, afterName = ""] = t.imposterAccused.split("{name}");

  return (
    <View className="grow gap-4">
      {outcome ? (
        <View className="items-center gap-1">
          <Text className="text-sm text-gray-500">
            {accused === null ? (
              t.imposterTie
            ) : (
              <>
                {beforeName}
                <Text style={{ color: playerColor(accused) }}>{names[accused]}</Text>
                {afterName}
              </>
            )}
          </Text>
          <Text className={`text-2xl font-bold ${outcome.crewWins ? "text-[#6BCB77]" : "text-[#FF6B6B]"}`}>
            {outcome.crewWins ? t.imposterCrewWins : t.imposterImpostersWin}
          </Text>
        </View>
      ) : null}

      <View className="my-auto gap-6 py-2">
        <View>
          <Text className="text-center text-base text-gray-500">{round.imposters.length === 1 ? t.imposterTitle : t.imposterWere}</Text>
          <Text className="text-center text-[44px] font-bold leading-[52px] text-gray-900">
            {round.imposters.flatMap((i, n) => [
              n > 0 ? ", " : "",
              <Text key={i} style={{ color: playerColor(i) }}>
                {names[i]}
              </Text>,
            ])}
          </Text>
        </View>
        <View>
          <Text className="text-center text-base text-gray-500">{t.imposterTheWord}</Text>
          <Text className="text-center text-[32px] font-bold leading-10 text-gray-900">{round.word}</Text>
        </View>
        {setup.mode === "similar-word" ? (
          <View>
            <Text className="text-center text-base text-gray-500">{t.imposterThePair}</Text>
            <Text className="text-center text-2xl font-bold text-gray-900">{round.pair}</Text>
          </View>
        ) : null}
      </View>

      {setup.scoreboard ? (
        <View className="rounded-[14px] bg-gray-100 p-4">
          <Text className="mb-2 text-sm font-medium text-gray-500">{t.imposterScores}</Text>
          {names
            .map((name, i) => ({ name, score: scores[i], color: playerColor(i) }))
            .sort((a, b) => b.score - a.score)
            .map(({ name, score, color }) => (
              <View key={name} className="flex-row justify-between py-1">
                <Text className="text-base font-semibold" style={{ color }}>
                  {name}
                </Text>
                <Text className="text-base font-bold text-gray-900">{score}</Text>
              </View>
            ))}
        </View>
      ) : null}

      <PrimaryButton label={t.imposterNextRound} onPress={onNextRound} />
      <Pressable onPress={onEnd} className="min-h-12 items-center justify-center active:opacity-60">
        <Text className="text-center text-[17px] font-semibold text-gray-700">{t.imposterEnd}</Text>
      </Pressable>
    </View>
  );
}
