import type { ReactNode } from "react";
import type { GameId } from "@/lib/game-list";

const SHAPES: Record<GameId, ReactNode> = {
  imposter: <path d="M3 7c3 1.5 6 2 9 2s6-.5 9-2v5c0 4-3 6-5 6s-3-2-4-2-2 2-4 2-5-2-5-6zM7 12.5h3M14 12.5h3" />,
  word: <path d="M4 5h16v11H11l-4 4v-4H4zM8 9h8M8 12h5" />,
  wolf: <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" />,
  potato: (
    <path d="M12 21c4 0 6.5-2.5 6.5-6 0-4-3-5.5-3.5-9-2 1-3 3-3 5-1-.5-1.5-1.5-1.5-3C7.5 10 5.5 12 5.5 15c0 3.5 2.5 6 6.5 6z" />
  ),
  who: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.5-6.5 8-6.5s8 2.5 8 6.5" />
    </>
  ),
  scale: <path d="M4 17a8 8 0 1 1 16 0M12 17l4-6" />,
  clue: <path d="M9 18h6M10 21h4M8.5 15A6 6 0 1 1 15.5 15c-.6.5-.5 1.5-.5 3H9c0-1.5.1-2.5-.5-3z" />,
  secret: (
    <>
      <rect x="3" y="8" width="5" height="8" rx="1" />
      <rect x="9.5" y="8" width="5" height="8" rx="1" />
      <rect x="16" y="8" width="5" height="8" rx="1" />
    </>
  ),
  plane: <path d="M3 11L21 3l-6 18-4-7zM11 14L21 3" />,
  tower: (
    <>
      <rect x="4" y="16" width="16" height="4" />
      <rect x="6" y="11" width="13" height="5" />
      <rect x="5" y="7" width="12" height="4" />
    </>
  ),
  bills: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" />,
};

export default function GameIcon({ id }: { id: GameId }) {
  return (
    <svg
      width="30"
      height="30"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      {SHAPES[id]}
    </svg>
  );
}
