import { GAME_THEME, teamColor, type WordTeam } from "@/lib/word-game";

// The team's colour fills its tile; the dark border keeps it apart on that same colour.
export default function WordScores({ teams, scores }: { teams: readonly WordTeam[]; scores: readonly number[] }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {teams.map((team, i) => (
        <div
          key={i}
          className="flex items-center justify-between gap-2 rounded-[14px] border-2 px-4 py-2.5"
          style={{ backgroundColor: teamColor(i), borderColor: GAME_THEME.bg, color: GAME_THEME.ink }}
        >
          <p className="truncate font-semibold">
            {team.name}
          </p>
          <p className="text-[26px] font-bold leading-8 tabular-nums">
            {scores[i]}
          </p>
        </div>
      ))}
    </div>
  );
}
