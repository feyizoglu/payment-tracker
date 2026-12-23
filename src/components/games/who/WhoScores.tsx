import { GAME_THEME } from "@/lib/who-game";

// The side's colour fills its tile, for players or teams.
export default function WhoScores({
  names,
  colors,
  scores,
}: {
  names: readonly string[];
  colors: readonly string[];
  scores: readonly number[];
}) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {names.map((name, i) => (
        <div
          key={i}
          className="flex items-center justify-between gap-2 rounded-[14px] border-2 px-4 py-2.5"
          style={{ backgroundColor: colors[i], borderColor: GAME_THEME.bg, color: GAME_THEME.ink }}
        >
          <p className="truncate font-semibold">
            {name}
          </p>
          <p className="text-[26px] font-bold leading-8 tabular-nums">
            {scores[i]}
          </p>
        </div>
      ))}
    </div>
  );
}
