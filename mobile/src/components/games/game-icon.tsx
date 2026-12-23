import { SymbolView, type SymbolViewProps } from "expo-symbols";

import type { GameId } from "@ptracker/shared/game-list";

const NAMES = {
  imposter: { ios: "theatermasks", android: "theater_comedy", web: "theater_comedy" },
  word: { ios: "text.bubble", android: "chat", web: "chat" },
  wolf: { ios: "moon", android: "bedtime", web: "bedtime" },
  potato: { ios: "flame", android: "local_fire_department", web: "local_fire_department" },
  who: { ios: "person", android: "person", web: "person" },
  scale: { ios: "gauge.with.dots.needle.67percent", android: "speed", web: "speed" },
  clue: { ios: "lightbulb", android: "lightbulb", web: "lightbulb" },
  secret: { ios: "rectangle.split.3x1", android: "view_week", web: "view_week" },
  plane: { ios: "paperplane", android: "send", web: "send" },
  tower: { ios: "books.vertical", android: "library_books", web: "library_books" },
  bills: { ios: "doc.text", android: "receipt_long", web: "receipt_long" },
} satisfies Record<GameId, SymbolViewProps["name"]>;

export function GameIcon({ id, color }: { id: GameId; color: string }) {
  return <SymbolView name={NAMES[id]} size={30} tintColor={color} />;
}
