import type { ReactNode } from "react";
import { GAME_THEME } from "@/lib/imposter";

// The game draws on its own dark background whatever the app theme is: the `dark` class
// switches the themed gray classes inside to their dark values. `color` replaces the
// background on the screens that belong to one player; text there is dark. `cover` fills
// the whole viewport above the page's header, for a screen tapped blind: no header link can
// be hit by mistake.
export default function GameFrame({ color, cover = false, children }: { color?: string; cover?: boolean; children: ReactNode }) {
  return (
    <div
      className={`dark flex flex-col p-4 ${
        cover
          ? "fixed inset-0 z-50 overflow-y-auto overscroll-contain"
          : "-mx-4 -mb-5 min-h-[calc(100dvh-137px)] sm:mx-0 sm:mb-0 sm:min-h-[min(680px,calc(100dvh-160px))] sm:rounded-2xl sm:p-6"
      }`}
      style={{ backgroundColor: color ?? GAME_THEME.bg, color: color ? GAME_THEME.ink : GAME_THEME.text }}
    >
      {children}
    </div>
  );
}
