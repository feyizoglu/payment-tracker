"use client";

import {
  useEffect,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { useLang } from "@/lib/i18n";
import { GAME_THEME, TAP_GUARD_MS } from "@/lib/imposter";
import { isDesktopPointer, subscribeDesktopPointer } from "@/lib/desktop-pointer";
import { action, screen } from "./styles";

// Without these a long press on a phone selects text, opens the context menu or is taken
// for a scroll, and the browser cancels the hold.
const holdStyle = { touchAction: "none", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" } as const;

// One player's turn while the cards are dealt. On touch the card shows only while it is
// held; with a mouse it has a Show / Hide button. Mount it with `key={turn}` so an open
// card can never carry over to the next player. The card has a fixed height: a longer card
// that made it grow would give the role away.
export default function DealTurn({
  name,
  revealed,
  onReveal,
  onNext,
  nextLabel,
  title,
  progress,
  children,
}: {
  name: string;
  /** The reducer accepted this player's reveal: they have seen their card. */
  revealed: boolean;
  onReveal: () => void;
  onNext: () => void;
  /** The Next button's label; "Next player" when not given. */
  nextLabel?: string;
  /** The line above the card; "Pass the phone to {name}" when not given. */
  title?: string;
  /** Whose card this is out of how many, e.g. "2 / 5". */
  progress?: string;
  children: ReactNode;
}) {
  const { t } = useLang();
  // False during prerender and before hydration: the hold card also works with a mouse.
  const desktop = useSyncExternalStore(subscribeDesktopPointer, isDesktopPointer, () => false);
  // The pointer mode the card was opened in, null while it is closed. A card opened in one
  // mode is closed in the other: that mode's handlers would never see the release.
  const [openedIn, setOpenedIn] = useState<boolean | null>(null);
  // Cleared on every mode change, or a flip back to the opening mode would show it again.
  const [lastMode, setLastMode] = useState(desktop);
  // Only a press that is still held is asked again: a card opened with Show or a key stays
  // open without a hand on it, and must not open on its own when the guard ends.
  const [held, setHeld] = useState(false);
  if (lastMode !== desktop) {
    setLastMode(desktop);
    setOpenedIn(null);
    setHeld(false);
  }

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        setOpenedIn(null);
        setHeld(false);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // The reducer ignores a reveal that comes too soon after the last tap. The card only
  // shows once the reveal was accepted, so "has seen it" and "may pass the phone on" never
  // disagree. Asking again after that would restart the tap guard and swallow Next.
  const show = (byHold = false) => {
    if (!revealed) onReveal();
    setOpenedIn(desktop);
    setHeld(byHold);
  };
  const hide = () => {
    setOpenedIn(null);
    setHeld(false);
  };
  const open = openedIn === desktop;
  const shown = open && revealed;

  // A hold that started inside the tap guard was ignored: ask once more when it has passed.
  useEffect(() => {
    if (!open || !held || revealed) return;
    const id = setTimeout(onReveal, TAP_GUARD_MS);
    return () => clearTimeout(id);
  }, [open, held, revealed, onReveal]);

  const hold = desktop
    ? undefined
    : {
        role: "button",
        tabIndex: 0,
        "aria-label": shown ? undefined : t.imposterHoldToSee,
        onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
          if (e.button !== undefined && e.button !== 0) return;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // The pointer may already be gone; the card still has to open.
          }
          show(true);
        },
        onPointerUp: hide,
        onPointerCancel: hide,
        onPointerLeave: hide,
        onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          if (e.repeat) return;
          if (shown) hide();
          else show();
        },
        onBlur: hide,
        onContextMenu: (e: MouseEvent<HTMLDivElement>) => e.preventDefault(),
      };

  return (
    <div className={`${screen} text-center`}>
      <div className="pt-2">
        <p className="break-words text-[26px] font-bold leading-8">{title ?? t.imposterPassTo.replace("{name}", () => name)}</p>
        <p className="mt-1.5 text-[15px] leading-[21px]">
          {t.imposterPassHint}
          {progress && ` ${progress}`}
        </p>
      </div>
      <div
        data-card
        className="flex h-[calc(100dvh-392px)] min-h-60 sm:h-96 flex-col items-center justify-center gap-4 rounded-[26px] p-6 focus:outline-none focus-visible:ring-2 focus-visible:ring-black/40"
        style={{ backgroundColor: GAME_THEME.bg, color: GAME_THEME.text, ...(desktop ? null : holdStyle) }}
        {...hold}
      >
        {shown ? (
          <div className="animate-[game-fade_150ms_ease-out] space-y-2">{children}</div>
        ) : (
          <p className="text-lg font-bold">{desktop ? "?" : t.imposterHoldToSee}</p>
        )}
        {desktop && (
          <button
            type="button"
            onClick={shown ? hide : () => show()}
            className="min-h-11 rounded-xl px-8 font-semibold"
            style={{ backgroundColor: GAME_THEME.text, color: GAME_THEME.ink }}
          >
            {shown ? t.imposterHide : t.imposterShow}
          </button>
        )}
      </div>
      <button type="button" disabled={!revealed} onClick={onNext} className={`${action.dark} mt-auto`}>
        {revealed ? (nextLabel ?? t.imposterNextPlayer) : t.imposterLookFirst}
      </button>
    </div>
  );
}
