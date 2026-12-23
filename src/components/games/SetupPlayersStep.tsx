"use client";

import { X } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { GAME_THEME, MAX_PLAYERS, playerColor } from "@/lib/imposter";

// Any game's setup with a player list: Imposter's and Wolf Night's.
export default function SetupPlayersStep<S extends { players: string[] }>({
  value,
  onChange,
  max = MAX_PLAYERS,
}: {
  value: S;
  onChange: (next: S) => void;
  /** The most players the game takes; Add is disabled there. */
  max?: number;
}) {
  const { t } = useLang();
  const setPlayers = (players: string[]) => onChange({ ...value, players });

  return (
    <div className="flex flex-col gap-2">
      {value.players.map((name, i) => (
        <div key={i} className="flex items-center rounded-[14px]" style={{ backgroundColor: playerColor(i) }}>
          <input
            value={name}
            onChange={(e) => setPlayers(value.players.map((p, j) => (j === i ? e.target.value : p)))}
            placeholder={t.imposterPlayerName}
            aria-label={t.imposterPlayerName}
            className="h-[50px] min-w-0 flex-1 rounded-[14px] bg-transparent px-4 text-lg font-semibold placeholder:text-black/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-black/40"
            style={{ color: GAME_THEME.ink }}
          />
          <button
            type="button"
            onClick={() => setPlayers(value.players.filter((_, j) => j !== i))}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] hover:bg-black/10"
            style={{ color: GAME_THEME.ink }}
            aria-label={t.imposterRemovePlayer}
          >
            <X className="h-5 w-5" strokeWidth={2.2} />
          </button>
        </div>
      ))}
      <button
        type="button"
        disabled={value.players.length >= max}
        onClick={() => setPlayers([...value.players, ""])}
        className="min-h-[50px] w-full rounded-[14px] border border-dashed border-[#6B7280] font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
      >
        {t.imposterAddPlayer}
      </button>
    </div>
  );
}
