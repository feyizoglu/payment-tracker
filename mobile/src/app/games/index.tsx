import { router } from "expo-router";
import { Pressable, Text, useColorScheme, View } from "react-native";

import { GAMES_ALONE, GAMES_TOGETHER, type GameTile } from "@ptracker/shared/game-list";
import { useLang } from "@ptracker/shared/i18n";
import { GameIcon } from "@/components/games/game-icon";
import { GamesPinSetup, useEnterGameModeOnce } from "@/components/games/game-mode-entry";
import { GameScreen } from "@/components/games/game-screen";

function Tile({ game }: { game: GameTile }) {
  const { t } = useLang();
  const { tile, ink } = useColorScheme() === "dark" ? game.dark : game.light;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(`/games/${game.id}`)}
      className="min-h-[148px] flex-1 gap-1 rounded-2xl p-3.5 active:opacity-80"
      style={{ backgroundColor: tile }}>
      <View className="flex-1 flex-row items-start justify-between gap-2">
        <GameIcon id={game.id} color={ink} />
        <Text className="shrink text-right font-medium text-[13px] leading-[18px]" style={{ color: ink }}>
          {t[game.tag]}
        </Text>
      </View>
      <Text className="font-bold text-[17px] leading-[22px] text-gray-900">{t[game.title]}</Text>
      <Text className="font-normal text-[13px] leading-[18px] text-gray-700">{t[game.tagline]}</Text>
    </Pressable>
  );
}

// Two tiles to a row; a last one on its own keeps the width of the others.
function Section({ title, hint, games }: { title: string; hint: string; games: GameTile[] }) {
  const rows = Array.from({ length: Math.ceil(games.length / 2) }, (_, i) => games.slice(i * 2, i * 2 + 2));
  return (
    <View className="gap-3">
      <View className="flex-row items-baseline justify-between gap-3">
        <Text accessibilityRole="header" className="font-semibold text-[17px] leading-6 text-gray-900">
          {title}
        </Text>
        <Text className="text-sm text-gray-600">{hint}</Text>
      </View>
      {rows.map((row) => (
        <View key={row[0].id} className="flex-row gap-3">
          {row.map((game) => (
            <Tile key={game.id} game={game} />
          ))}
          {row.length === 1 ? <View className="flex-1 p-3.5" /> : null}
        </View>
      ))}
    </View>
  );
}

export default function GamesScreen() {
  const { t, lang, setLang } = useLang();
  const pinReady = useEnterGameModeOnce();

  if (!pinReady) return <GamesPinSetup title={t.games} />;

  return (
    <GameScreen
      title={t.games}
      right={
        // Settings is out of reach in game mode, so the language is changed here.
        <Pressable
          onPress={() => setLang(lang === "tr" ? "en" : "tr")}
          accessibilityRole="button"
          accessibilityLabel={t.language}
          className="h-11 w-11 items-center justify-center">
          <Text className="text-2xl">{lang === "tr" ? "🇹🇷" : "🇬🇧"}</Text>
        </Pressable>
      }>
      <Section title={t.gamesTogether} hint={t.gamesTogetherHint} games={GAMES_TOGETHER} />
      <Section title={t.gamesAlone} hint={t.gamesAloneHint} games={GAMES_ALONE} />
    </GameScreen>
  );
}
