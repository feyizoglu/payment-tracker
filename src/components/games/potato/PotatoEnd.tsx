"use client";

import { useLang } from "@/lib/i18n";
import { GAME_THEME, fillTemplate, playerColor } from "@/lib/hot-potato";
import { action, choiceLabel, screen } from "../styles";

export default function PotatoEnd({
  players,
  winner,
  outOrder,
  onPlayAgain,
  onNewGame,
}: {
  players: string[];
  winner: number;
  /** Seats in the order they went out. */
  outOrder: number[];
  onPlayAgain: () => void;
  onNewGame: () => void;
}) {
  const { t } = useLang();

  return (
    <div className={`${screen} text-center`}>
      <p
        className="break-words rounded-2xl px-4 py-6 text-4xl font-bold"
        style={{ backgroundColor: playerColor(winner), color: GAME_THEME.ink }}
      >
        {fillTemplate(t.potatoWins, { name: players[winner] })}
      </p>
      <div className="space-y-2 text-left">
        <h3 className={choiceLabel}>{t.potatoOutOrder}</h3>
        <ol className="list-inside list-decimal space-y-2">
          {outOrder.map((seat) => (
            <li
              key={seat}
              className="min-h-[50px] rounded-[14px] px-4 py-3 font-semibold"
              style={{ backgroundColor: playerColor(seat), color: GAME_THEME.ink }}
            >
              {players[seat]}
            </li>
          ))}
        </ol>
      </div>
      <div className="mt-auto flex flex-col gap-1 pt-2">
        <button
          type="button"
          onClick={onPlayAgain}
          className={action.primary}
        >
          {t.potatoPlayAgain}
        </button>
        <button
          type="button"
          onClick={onNewGame}
          className={action.quiet}
        >
          {t.potatoNewGame}
        </button>
      </div>
    </div>
  );
}
