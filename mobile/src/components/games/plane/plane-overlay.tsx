import { Pressable, Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import type { PlanePhase } from "@ptracker/shared/paper-plane";
import { fillTemplate } from "@ptracker/shared/scale-game";
import { SoloHud } from "@/components/games/solo-hud";
import { PrimaryButton } from "@/components/ui/primary-button";

export function PlaneOverlay({
  phase,
  score,
  best,
  newBest,
  guard,
  ink,
  onAgain,
  onBack,
}: {
  phase: PlanePhase;
  score: number;
  /** Null while the stored best is not known yet: the best line stays blank but keeps its space. */
  best: number | null;
  newBest: boolean;
  guard: boolean;
  ink: string;
  onAgain: () => void;
  onBack: () => void;
}) {
  const { t } = useLang();
  const bestLine = best !== null ? fillTemplate(t.soloBest, { n: String(best) }) : " ";
  if (phase === "flying") {
    return <SoloHud main={String(score)} side={bestLine} ink={ink} />;
  }
  if (phase === "ready" || phase === "paused") {
    return (
      <View pointerEvents="none" style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center", gap: 8, paddingTop: "45%" }}>
        {phase === "ready" ? (
          <Text className="text-base font-semibold" style={{ color: ink }}>
            {bestLine}
          </Text>
        ) : (
          <Text className="text-5xl font-bold" style={{ color: ink }}>
            {score}
          </Text>
        )}
        <Text className="text-center text-xl font-bold" style={{ color: ink }}>
          {phase === "ready" ? t.soloTapToStart : t.soloTapToContinue}
        </Text>
      </View>
    );
  }
  return (
    <View style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.2)", padding: 24 }}>
      <View className="w-full max-w-xs gap-3 rounded-[26px] bg-surface p-6">
        <Text className="text-center text-base text-gray-600">{t.soloScore}</Text>
        <Text className="text-center text-5xl font-bold text-gray-900">{score}</Text>
        {newBest ? (
          <Text className="text-center text-base font-semibold text-sky-600">{t.soloNewBest}</Text>
        ) : (
          <Text className="text-center text-base text-gray-700">{bestLine}</Text>
        )}
        <PrimaryButton label={t.soloAgain} onPress={onAgain} disabled={guard} />
        <Pressable accessibilityRole="button" onPress={onBack} disabled={guard} className={`min-h-12 items-center justify-center active:opacity-60 ${guard ? "opacity-50" : ""}`}>
          <Text className="text-[17px] font-semibold text-gray-700">{t.soloBackToGames}</Text>
        </Pressable>
      </View>
    </View>
  );
}
