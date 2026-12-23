import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useLang } from "@ptracker/shared/i18n";
import type { HuntPhase } from "@ptracker/shared/bill-hunt";
import { fillTemplate } from "@ptracker/shared/scale-game";
import { SoloHud } from "@/components/games/solo-hud";
import { PrimaryButton } from "@/components/ui/primary-button";

export function HuntOverlay({
  phase,
  month,
  coins,
  score,
  sped,
  best,
  newBest,
  guard,
  ink,
  onStart,
  onSpeedUp,
  onCallBack,
  onAgain,
  onBack,
}: {
  phase: HuntPhase;
  month: number;
  coins: number;
  score: number;
  sped: boolean;
  /** Null while the stored best is not known yet: the best line stays blank but keeps its space. */
  best: number | null;
  newBest: boolean;
  guard: boolean;
  ink: string;
  onStart: () => void;
  onSpeedUp: () => void;
  onCallBack: () => void;
  onAgain: () => void;
  onBack: () => void;
}) {
  const { t } = useLang();
  const { bottom } = useSafeAreaInsets();
  const bestLine = best !== null ? fillTemplate(t.soloBest, { n: String(best) }) : " ";
  if (phase === "ready") {
    return (
      <View style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 }}>
        <Text className="text-base font-semibold" style={{ color: ink }}>
          {bestLine}
        </Text>
        <Text className="text-center text-base leading-[23px]" style={{ color: ink }}>
          {t.huntDesc}
        </Text>
        <View style={{ alignSelf: "stretch" }}>
          <PrimaryButton label={t.huntStart} onPress={onStart} />
        </View>
        <Text className="text-center text-sm" style={{ color: ink }}>
          {t.huntHint}
        </Text>
      </View>
    );
  }
  if (phase === "aiming" || phase === "throwing") {
    return (
      <>
        <SoloHud
          main={fillTemplate(t.huntMonth, { n: String(month) })}
          side={fillTemplate(coins === 1 ? t.huntCoinsOne : t.huntCoins, { n: String(coins) })}
          ink={ink}
        />
        {phase === "throwing" ? (
          <View style={{ position: "absolute", bottom: bottom + 16, left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: 8 }}>
            <Pressable
              accessibilityRole="button"
              onPress={onSpeedUp}
              disabled={sped}
              className={`min-h-11 justify-center rounded-xl bg-black/70 px-4 ${sped ? "opacity-40" : ""}`}>
              <Text className="text-[15px] font-semibold text-white">{t.huntSpeedUp}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={onCallBack} className="min-h-11 justify-center rounded-xl bg-black/70 px-4">
              <Text className="text-[15px] font-semibold text-white">{t.huntCallBack}</Text>
            </Pressable>
          </View>
        ) : (
          <View pointerEvents="none" style={{ position: "absolute", bottom: bottom + 20, left: 16, right: 16 }}>
            <Text className="text-center text-base" style={{ color: ink }}>
              {t.huntHint}
            </Text>
          </View>
        )}
      </>
    );
  }
  return (
    <View style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.2)", padding: 24 }}>
      <View className="w-full max-w-xs gap-3 rounded-[26px] bg-surface p-6">
        <Text className="text-center text-base text-gray-600">{t.huntScore}</Text>
        <Text className="text-center text-5xl font-bold text-gray-900">{score}</Text>
        {newBest ? (
          <Text className="text-center text-base font-semibold text-amber-700">{t.soloNewBest}</Text>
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
