import type { ReactNode } from "react";

/** The box of a game drawn on a canvas: the screen's width on a phone, a card from `sm`. */
export const soloBox =
  "relative -mx-4 -mb-5 h-[calc(100dvh-137px)] min-h-[420px] select-none overflow-hidden touch-none sm:mx-0 sm:mb-0 sm:h-[70vh] sm:max-h-[760px] sm:rounded-2xl";

/** The canvas sits under the strip, so nothing drawn can run behind the score. */
export const soloCanvas = "absolute inset-x-0 bottom-0 top-[68px] h-[calc(100%-68px)] w-full";

/** The strip over the canvas while a game runs: the score on the left, a small note on the right. */
export default function SoloHud({ main, side, ink }: { main: ReactNode; side: string; ink: string }) {
  return (
    <div data-hud className="pointer-events-none absolute inset-x-0 top-0 flex h-[68px] items-center justify-between gap-3 px-4" style={{ color: ink }}>
      <p className="text-[44px] font-bold leading-none tabular-nums">{main}</p>
      <p className="text-[15px] font-semibold">{side}</p>
    </div>
  );
}
