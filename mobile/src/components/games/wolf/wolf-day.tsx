import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import {
  GAME_THEME,
  ROLE_NAME_KEYS,
  formatCountdown,
  livingSeats,
  playerColor,
  remainingSeconds,
  type GameState,
} from "@ptracker/shared/wolf-game";
import { WolfPicker } from "@/components/games/wolf/wolf-picker";
import { WolfRulesButton } from "@/components/games/wolf/wolf-rules-button";
import { PrimaryButton } from "@/components/ui/primary-button";

// The day: the table talks (with the optional timer), then the phone holder enters the vote.
// The timer counts to the day's end time in the game state, so leaving for the rules does not
// restart it; it stands still while the day is paused (the screen pauses it off screen). It does
// not buzz: the game has no sound or vibration.
export function WolfDay({
  state,
  onVote,
  onTalk,
  onVoteOut,
  onRules,
}: {
  state: GameState;
  onVote: () => void;
  onTalk: () => void;
  onVoteOut: (seat: number | null) => void;
  onRules: () => void;
}) {
  const { t } = useLang();
  const [now, setNow] = useState(() => Date.now());
  const ticking = state.setup.timerMinutes > 0 && state.dayStep === "talk";

  useEffect(() => {
    if (!ticking) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [ticking]);

  // Back from the background the last tick is old: read the clock again as it starts.
  useEffect(() => setNow(Date.now()), [state.dayPausedAt]);

  // The clock stands still on the vote screen: read it again, so the talk never shows the old time.
  const backToTalk = () => {
    setNow(Date.now());
    onTalk();
  };

  const names = state.setup.players;
  const living = livingSeats(state);
  const ink = { color: GAME_THEME.ink };

  if (state.dayStep === "vote") {
    return (
      <View className="grow gap-4">
        <Text className="pt-2 text-center text-[26px] font-bold leading-8 text-gray-900">{t.wolfVoteQuestion}</Text>
        <WolfPicker
          options={living.map((seat) => ({ seat, enabled: true }))}
          names={names}
          selected={null}
          onPick={onVoteOut}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => onVoteOut(null)}
          className="mt-auto min-h-[54px] items-center justify-center rounded-[14px] border border-gray-300 active:opacity-60">
          <Text className="text-center text-[17px] font-semibold text-gray-900">{t.wolfNobody}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={backToTalk} className="min-h-12 items-center justify-center active:opacity-60">
          <Text className="text-center text-[17px] font-semibold text-gray-700">{t.back}</Text>
        </Pressable>
      </View>
    );
  }

  const left = remainingSeconds(state.dayEndsAt, state.dayPausedAt ?? now);
  const out = names.flatMap((_, seat) => (state.alive[seat] ? [] : [seat]));

  return (
    <View className="grow gap-4">
      <WolfRulesButton onPress={onRules} />
      <Text className="text-center text-[28px] font-bold leading-[34px] text-gray-900">
        {t.wolfDayN.replace("{n}", String(state.night?.number ?? 1))}
      </Text>
      {state.setup.timerMinutes > 0 ? (
        <Text className={`text-center font-bold ${left === 0 ? "text-5xl text-[#FF6B6B]" : "text-[64px] leading-[72px] text-gray-900"}`} style={{ fontVariant: ["tabular-nums"] }}>
          {left === 0 ? t.imposterTimeUp : formatCountdown(left)}
        </Text>
      ) : null}
      <View className="gap-2">
        <Text className="text-sm font-medium text-gray-500">{t.wolfInGame}</Text>
        <View className="flex-row flex-wrap gap-2">
          {living.map((seat) => (
            <View key={seat} className="rounded-full px-4 py-2" style={{ backgroundColor: playerColor(seat) }}>
              <Text className="text-base font-semibold" style={ink}>
                {names[seat]}
              </Text>
            </View>
          ))}
        </View>
      </View>
      {out.length > 0 ? (
        <View className="gap-2">
          <Text className="text-sm font-medium text-gray-500">{t.wolfOut}</Text>
          <View className="flex-row flex-wrap gap-2">
            {out.map((seat) => (
              <View key={seat} className="rounded-full px-4 py-2 opacity-60" style={{ backgroundColor: playerColor(seat) }}>
                <Text className="text-base" style={ink}>
                  <Text style={{ textDecorationLine: "line-through" }}>{names[seat]}</Text>
                  {state.setup.showRoles ? ` · ${t[ROLE_NAME_KEYS[state.roles[seat]]]}` : ""}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      <View className="mt-auto">
        <PrimaryButton label={t.wolfVote} onPress={onVote} />
      </View>
    </View>
  );
}
