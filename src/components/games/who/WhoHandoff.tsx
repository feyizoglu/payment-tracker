"use client";

import { useLang } from "@/lib/i18n";
import { GAME_THEME, fillTemplate } from "@/lib/who-game";
import { screen } from "../styles";

// Render on the guesser's (or their team's) colour. Start is large: the guesser may tap it
// with the phone already on their forehead.
export default function WhoHandoff({
  guesser,
  team,
  round,
  rounds,
  onStart,
}: {
  guesser: string;
  /** The guesser's team, or null in a solo game. */
  team: string | null;
  round: number;
  rounds: number;
  onStart: () => void;
}) {
  const { t } = useLang();
  const title =
    team === null ? fillTemplate(t.whoGuesses, { name: guesser }) : fillTemplate(t.whoTeamGuesses, { team, name: guesser });

  return (
    <div className={`${screen} text-center`}>
      <p className="pt-3 text-[15px] font-semibold">
        {fillTemplate(t.whoRound, { n: String(round), total: String(rounds) })}
      </p>
      <p className="break-words text-[32px] font-bold leading-10">{title}</p>
      <p className="text-[15px] leading-[21px]">{t.whoHandoffHint}</p>
      <button
        type="button"
        onClick={onStart}
        className="min-h-[200px] flex-1 rounded-[26px] text-[40px] font-bold"
        style={{ backgroundColor: GAME_THEME.bg, color: GAME_THEME.text }}
      >
        {t.whoStart}
      </button>
    </div>
  );
}
