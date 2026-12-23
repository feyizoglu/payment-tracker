"use client";

import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n";
import {
  GAME_THEME,
  ROLE_NAME_KEYS,
  formatCountdown,
  livingSeats,
  playerColor,
  remainingSeconds,
  type GameState,
} from "@/lib/wolf-game";
import WolfPicker from "./WolfPicker";
import WolfRulesButton from "./WolfRulesButton";
import { action, choiceLabel, screen } from "../styles";

// The day: the table talks (with the optional timer), then the phone holder enters the vote.
// The timer counts to the day's end time in the game state, so leaving for the rules does
// not restart it.
export default function WolfDay({
  state,
  onVote,
  onTalk,
  onVoteOut,
  onRules,
}: {
  state: GameState;
  onVote: () => void;
  onTalk: () => void;
  onVoteOut: (seat: number | null) => void;
  onRules: () => void;
}) {
  const { t } = useLang();
  const [now, setNow] = useState(() => Date.now());
  const ticking = state.setup.timerMinutes > 0 && state.dayStep === "talk";

  useEffect(() => {
    if (!ticking) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [ticking]);

  // The clock stands still on the vote screen: read it again, so the talk never shows the old time.
  const backToTalk = () => {
    setNow(Date.now());
    onTalk();
  };

  const names = state.setup.players;
  const living = livingSeats(state);
  const chip = (seat: number) => ({ backgroundColor: playerColor(seat), color: GAME_THEME.ink });

  if (state.dayStep === "vote") {
    return (
      <div className={`${screen} text-center`}>
        <p className="pt-2 text-[26px] font-bold leading-8 text-gray-900">{t.wolfVoteQuestion}</p>
        <WolfPicker
          options={living.map((seat) => ({ seat, enabled: true }))}
          names={names}
          selected={null}
          onPick={onVoteOut}
        />
        <button
          type="button"
          onClick={() => onVoteOut(null)}
          className={`${action.outline} mt-auto`}
        >
          {t.wolfNobody}
        </button>
        <button type="button" onClick={backToTalk} className={action.quiet}>
          {t.back}
        </button>
      </div>
    );
  }

  const left = remainingSeconds(state.dayEndsAt, now);
  const out = names.flatMap((_, seat) => (state.alive[seat] ? [] : [seat]));

  return (
    <div className={`${screen} text-center`}>
      <WolfRulesButton onClick={onRules} />
      <p className="text-[28px] font-bold leading-[34px] text-gray-900">{t.wolfDayN.replace("{n}", String(state.night?.number ?? 1))}</p>
      {state.setup.timerMinutes > 0 && (
        <p className={`font-bold tabular-nums ${left === 0 ? "text-5xl text-[#FF6B6B]" : "text-[64px] leading-[72px] text-gray-900"}`}>
          {left === 0 ? t.imposterTimeUp : formatCountdown(left)}
        </p>
      )}
      <section className="space-y-2 text-left">
        <h3 className={choiceLabel}>{t.wolfInGame}</h3>
        <div className="flex flex-wrap gap-2">
          {living.map((seat) => (
            <span key={seat} className="rounded-full px-4 py-2 font-semibold" style={chip(seat)}>
              {names[seat]}
            </span>
          ))}
        </div>
      </section>
      {out.length > 0 && (
        <section className="space-y-2 text-left">
          <h3 className={choiceLabel}>{t.wolfOut}</h3>
          <div className="flex flex-wrap gap-2">
            {out.map((seat) => (
              <span key={seat} className="rounded-full px-4 py-2 opacity-60" style={chip(seat)}>
                <span className="line-through">{names[seat]}</span>
                {state.setup.showRoles && ` · ${t[ROLE_NAME_KEYS[state.roles[seat]]]}`}
              </span>
            ))}
          </div>
        </section>
      )}
      <button
        type="button"
        onClick={onVote}
        className={`${action.primary} mt-auto`}
      >
        {t.wolfVote}
      </button>
    </div>
  );
}
