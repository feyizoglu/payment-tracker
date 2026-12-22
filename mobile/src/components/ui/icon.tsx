import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useContext } from "react";
import { useColorScheme } from "react-native";

import { DarkIcons } from "@/lib/dark-icons";

const NAMES = {
  add: { ios: "plus", android: "add", web: "add" },
  back: { ios: "chevron.left", android: "chevron_left", web: "chevron_left" },
  book: { ios: "book", android: "menu_book", web: "menu_book" },
  calendar: { ios: "calendar", android: "calendar_today", web: "calendar_today" },
  check: { ios: "checkmark", android: "check", web: "check" },
  close: { ios: "xmark", android: "close", web: "close" },
  down: { ios: "chevron.down", android: "keyboard_arrow_down", web: "keyboard_arrow_down" },
  forward: { ios: "chevron.right", android: "chevron_right", web: "chevron_right" },
  games: { ios: "gamecontroller", android: "sports_esports", web: "sports_esports" },
  list: { ios: "list.bullet", android: "format_list_bulleted", web: "format_list_bulleted" },
  refresh: { ios: "arrow.clockwise", android: "refresh", web: "refresh" },
  up: { ios: "chevron.up", android: "keyboard_arrow_up", web: "keyboard_arrow_up" },
} satisfies Record<string, SymbolViewProps["name"]>;

export type IconName = keyof typeof NAMES;

// Symbols take a colour value, not a class, so the light and dark grays are repeated here.
const TINTS = {
  strong: { light: "#111827", dark: "#F9FAFB" },
  muted: { light: "#4B5563", dark: "#D1D5DB" },
  onColor: { light: "#FFFFFF", dark: "#FFFFFF" },
};

export function Icon({ name, size = 22, tone = "muted" }: { name: IconName; size?: number; tone?: keyof typeof TINTS }) {
  const system = useColorScheme();
  const scheme = useContext(DarkIcons) || system === "dark" ? "dark" : "light";
  return <SymbolView name={NAMES[name]} size={size} tintColor={TINTS[tone][scheme]} />;
}
