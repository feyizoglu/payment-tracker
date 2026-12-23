"use client";

import { action, screen } from "../styles";

// The screen before a secret one: it names who may look and shows nothing secret itself.
export default function ClueGate({
  title,
  hint,
  label,
  onReveal,
  onColor = false,
}: {
  title: string;
  hint: string;
  label: string;
  onReveal: () => void;
  /** Rendered on a player's colour: the button is the game's dark one. */
  onColor?: boolean;
}) {
  return (
    <div className={`${screen} text-center`}>
      <div className="my-auto space-y-2">
        <p className="break-words text-[32px] font-bold leading-10">{title}</p>
        <p className="break-words text-[15px] leading-[21px]">{hint}</p>
      </div>
      <button type="button" onClick={onReveal} className={onColor ? action.dark : action.primary}>
        {label}
      </button>
    </div>
  );
}
