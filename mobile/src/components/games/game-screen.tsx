import { router, usePathname } from "expo-router";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useLang } from "@ptracker/shared/i18n";
import { GAME_THEME } from "@ptracker/shared/imposter";
import { IconButton } from "@/components/ui/icon-button";
import { useAppLock } from "@/lib/app-lock-context";
import { DarkIcons } from "@/lib/dark-icons";
import { askToLeave, leaveGameScreen } from "@/lib/leave-game";
import { gameDarkVars } from "@/lib/game-theme";

// Header with a back action + body, shared by the games screens.
// - `tone="game"`: the fixed dark game look, whatever the app theme is. The status bar is
//   left alone: the game stays mounted under the PIN screen, which follows the app theme.
// - `color`: fills the body with a player's colour.
// - `right`: the screen's own header action. In game mode the games list also has the exit;
//   the other screens lead back to that list.
// - `scroll={false}`: a plain body. A held card inside a ScrollView loses the press as soon
//   as the finger drifts.
// - `bleed`: no space around a plain body, for a game that draws its own page.
// - `nav={false}`: no back, exit or own action in the header, only the title, for a screen
//   tapped blind or a game being played.
// - `confirmBack`: a game is in progress, so the back asks before leaving it.
// - `onBack`: the screen handles its header back itself (Wolf Night's This game goes to setup).
export function GameScreen({
  title,
  tone = "app",
  color,
  scroll = true,
  bleed = false,
  nav = true,
  confirmBack = false,
  onBack,
  right,
  children,
}: {
  title: string;
  tone?: "app" | "game";
  color?: string;
  scroll?: boolean;
  bleed?: boolean;
  nav?: boolean;
  confirmBack?: boolean;
  onBack?: () => void;
  right?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useLang();
  const { top, bottom } = useSafeAreaInsets();
  const { lock } = useAppLock();
  const path = usePathname();
  // In game mode the games list is the root: going "back" from it would leave the games.
  const showBack = nav && !(lock.gameMode && path === "/games");
  const game = tone === "game";
  const fill = color ? { backgroundColor: color } : null;
  const exit =
    nav && lock.gameMode && path === "/games" ? (
      <Pressable accessibilityRole="button" onPress={() => router.push("/app-lock")} className="h-11 justify-center px-3 active:opacity-60">
        <Text className="font-medium text-sm text-gray-700">{t.gameModeExit}</Text>
      </Pressable>
    ) : null;
  const back = () => {
    if (onBack) return onBack();
    const leave = () => leaveGameScreen(lock.gameMode);
    if (confirmBack) askToLeave(t, leave);
    else leave();
  };

  const content = (
    <>
      <View className={`h-[52px] flex-row items-center border-b px-1 ${game ? "border-gray-100" : "border-gray-200 bg-surface"}`}>
        {showBack ? <IconButton icon="back" label={t.back} onPress={back} /> : <View className={game ? "w-11" : "w-3"} />}
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          className={`flex-1 font-semibold text-gray-900 ${game ? "text-center text-[17px]" : "text-lg"}`}>
          {title}
        </Text>
        <View className="min-w-11 flex-row items-center justify-end">
          {nav ? right : null}
          {exit}
        </View>
      </View>
      {scroll ? (
        <ScrollView
          className="flex-1"
          style={fill}
          contentContainerClassName="grow gap-4 p-4"
          contentContainerStyle={{ paddingBottom: bottom + 16 }}
          keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View className={bleed ? "flex-1" : "flex-1 gap-4 p-4"} style={[fill, bleed ? null : { paddingBottom: bottom + 16 }]}>
          {children}
        </View>
      )}
    </>
  );

  return (
    <KeyboardAvoidingView
      className={game ? "flex-1" : "flex-1 bg-gray-50"}
      style={[{ paddingTop: top }, game ? { backgroundColor: GAME_THEME.bg } : null]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}>
      {game ? (
        <DarkIcons.Provider value>
          <View className="flex-1" style={gameDarkVars}>
            {content}
          </View>
        </DarkIcons.Provider>
      ) : (
        content
      )}
    </KeyboardAvoidingView>
  );
}
