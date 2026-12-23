"use client";

import { useLang } from "@/lib/i18n";
import { GAME_THEME, ROLE_NAME_KEYS, playerColor, type GameState } from "@/lib/wolf-game";
import { action, screen } from "../styles";

// The narrator's list of every player's role, shown once after the deal.
export default function WolfRoster({ state, onStart }: { state: GameState; onStart: () => void }) {
  const { t } = useLang();
  return (
    <div className={`${screen} text-left`}>
      <p className="pt-2 text-center text-[26px] font-bold leading-8">{t.wolfAllRoles}</p>
      <ul className="space-y-2">
        {state.setup.players.map((name, seat) => (
          <li
            key={seat}
            className="flex items-center justify-between min-h-[50px] rounded-[14px] px-4 py-2"
            style={{ backgroundColor: playerColor(seat), color: GAME_THEME.ink }}
          >
            <span className="font-semibold">{name}</span>
            <span>{t[ROLE_NAME_KEYS[state.roles[seat]]]}</span>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onStart}
        className={`${action.dark} mt-auto`}
      >
        {t.wolfStartNight}
      </button>
    </div>
  );
}
