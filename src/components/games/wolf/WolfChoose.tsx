"use client";

import { useLang } from "@/lib/i18n";
import { GAME_THEME, pickOptions, visitTask, type GameState } from "@/lib/wolf-game";
import WolfPicker from "./WolfPicker";
import { screen } from "../styles";

// The open half of a night visit, on the visitor's colour. The table can see it, so it is the
// same for every role: every living player, all alike (and Nobody on the witch lap), and a tap
// moves on to the held result.
export default function WolfChoose({
  state,
  onPick,
}: {
  state: GameState;
  /** null is Nobody. */
  onPick: (seat: number | null) => void;
}) {
  const { t } = useLang();
  const night = state.night;
  if (!night || !visitTask(state)) return null;
  const names = state.setup.players;
  const seat = night.order[night.visit];

  return (
    <div className={`${screen} text-center`}>
      <div className="pt-1">
        <p className="text-[15px] leading-5">{t.wolfVisitTitle.replace("{n}", String(night.number))}</p>
        <p className="break-words text-[32px] font-bold leading-[38px]">{names[seat]}</p>
      </div>
      <p className="text-lg font-semibold">{t.wolfChoosePlayer}</p>
      <WolfPicker options={pickOptions(state)} names={names} selected={null} onPick={onPick} fill />
      {night.lap === "witch" && (
        <button
          type="button"
          onClick={() => onPick(null)}
          className="min-h-[54px] rounded-[18px] border-2 text-lg font-bold"
          style={{ borderColor: GAME_THEME.bg }}
        >
          {t.wolfNobody}
        </button>
      )}
      <p className="text-sm">{t.wolfSameScreen}</p>
    </div>
  );
}
