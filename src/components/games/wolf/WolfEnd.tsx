"use client";

import { useLang } from "@/lib/i18n";
import { GAME_THEME, ROLE_NAME_KEYS, playerColor, type GameState } from "@/lib/wolf-game";
import { action, screen } from "../styles";

export default function WolfEnd({
  state,
  onPlayAgain,
  onNewGame,
}: {
  state: GameState;
  onPlayAgain: () => void;
  onNewGame: () => void;
}) {
  const { t } = useLang();
  const village = state.winner === "village";

  return (
    <div className={`${screen} text-center`}>
      <p className={`pt-3 text-4xl font-bold ${village ? "text-[#6BCB77]" : "text-[#FF6B6B]"}`}>
        {village ? t.wolfVillageWins : t.wolfWolvesWin}
      </p>
      <ul className="space-y-2 text-left">
        {state.setup.players.map((name, seat) => (
          <li
            key={seat}
            className={`flex items-center justify-between min-h-[50px] rounded-[14px] px-4 py-2 ${state.alive[seat] ? "" : "opacity-60"}`}
            style={{ backgroundColor: playerColor(seat), color: GAME_THEME.ink }}
          >
            <span className={`font-semibold ${state.alive[seat] ? "" : "line-through"}`}>{name}</span>
            <span>{t[ROLE_NAME_KEYS[state.roles[seat]]]}</span>
          </li>
        ))}
      </ul>
      <div className="mt-auto flex flex-col gap-1 pt-2">
        <button
          type="button"
          onClick={onPlayAgain}
          className={action.primary}
        >
          {t.wolfPlayAgain}
        </button>
        <button
          type="button"
          onClick={onNewGame}
          className={action.quiet}
        >
          {t.wolfNewGame}
        </button>
      </div>
    </div>
  );
}
