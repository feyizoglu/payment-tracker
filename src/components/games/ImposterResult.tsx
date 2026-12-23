"use client";

import { useLang } from "@/lib/i18n";
import { playerColor, type GameState } from "@/lib/imposter";
import { action, screen } from "./styles";

export default function ImposterResult({
  state,
  onNextRound,
  onEnd,
}: {
  state: GameState;
  onNextRound: () => void;
  onEnd: () => void;
}) {
  const { t } = useLang();
  const { round, outcome, setup, scores } = state;
  if (!round) return null;
  const names = setup.players;
  const accused = outcome?.accused ?? null;
  const [beforeName, afterName = ""] = t.imposterAccused.split("{name}");

  return (
    <div className={`${screen} text-center`}>
      {outcome && (
        <div className="space-y-1">
          <p className="text-sm text-gray-500">
            {accused === null ? (
              t.imposterTie
            ) : (
              <>
                {beforeName}
                <span style={{ color: playerColor(accused) }}>{names[accused]}</span>
                {afterName}
              </>
            )}
          </p>
          <p className={`text-2xl font-bold ${outcome.crewWins ? "text-green-600" : "text-red-600"}`}>
            {outcome.crewWins ? t.imposterCrewWins : t.imposterImpostersWin}
          </p>
        </div>
      )}

      <div className="my-auto space-y-6 py-2">
        <div>
          <p className="text-gray-500">{round.imposters.length === 1 ? t.imposterTitle : t.imposterWere}</p>
          <p className="break-words text-[44px] font-bold leading-[52px]">
            {round.imposters.flatMap((i, n) => [
              n > 0 ? ", " : "",
              <span key={i} style={{ color: playerColor(i) }}>
                {names[i]}
              </span>,
            ])}
          </p>
        </div>
        <div>
          <p className="text-gray-500">{t.imposterTheWord}</p>
          <p className="break-words text-[32px] font-bold leading-10 text-gray-900">{round.word}</p>
        </div>
        {setup.mode === "similar-word" && (
          <div>
            <p className="text-gray-500">{t.imposterThePair}</p>
            <p className="break-words text-2xl font-bold text-gray-900">{round.pair}</p>
          </div>
        )}
      </div>

      {setup.scoreboard && (
        <div className="rounded-[14px] bg-gray-100 p-4 text-left">
          <p className="mb-2 text-sm font-medium text-gray-500">{t.imposterScores}</p>
          {names
            .map((name, i) => ({ name, score: scores[i], color: playerColor(i) }))
            .sort((a, b) => b.score - a.score)
            .map(({ name, score, color }) => (
              <div key={name} className="flex justify-between py-1 text-gray-900">
                <span className="font-semibold" style={{ color }}>
                  {name}
                </span>
                <b>{score}</b>
              </div>
            ))}
        </div>
      )}

      <div className="mt-auto flex flex-col gap-1 pt-2">
        <button
          type="button"
          onClick={onNextRound}
          className={action.primary}
        >
          {t.imposterNextRound}
        </button>
        <button
          type="button"
          onClick={onEnd}
          className={action.quiet}
        >
          {t.imposterEnd}
        </button>
      </div>
    </div>
  );
}
