import type { supabaseAdmin } from "@/lib/supabase";

type Db = ReturnType<typeof supabaseAdmin>;

// The server reads with the service role, so these checks are all that keeps one team from another.
// A read that fails is an error of its own, not "no membership": nothing is shown or added.
export const TEAMS_UNREADABLE = "Could not check your teams";

// null when the read fails.
export async function teamIdsOf(db: Db, userId: string): Promise<string[] | null> {
  const { data, error } = await db.from("team_members").select("team_id").eq("user_id", userId);
  if (error) {
    console.error("team-access teamIdsOf:", error.message);
    return null;
  }
  return (data ?? []).map((row: { team_id: string }) => row.team_id);
}

export type AddTarget = { userId: string } | { error: string; status: 400 | 403 | 500 };

// Whose row a new payment, reminder or asset becomes: the caller's own, or, for a team owner
// adding an asset, another member's.
export async function addTarget(
  db: Db,
  callerId: string,
  body: { team_id?: string | null; target_user_id?: string | null }
): Promise<AddTarget> {
  const targetId = body.target_user_id || callerId;
  if (!body.team_id) {
    if (targetId === callerId) return { userId: callerId };
    return { error: "team_id required when specifying target_user_id", status: 400 };
  }
  const { data, error } = await db
    .from("team_members")
    .select("user_id, role")
    .eq("team_id", body.team_id)
    .in("user_id", [callerId, targetId]);
  if (error) {
    console.error("team-access addTarget:", error.message);
    return { error: TEAMS_UNREADABLE, status: 500 };
  }
  const roleOf = (userId: string) => data?.find((row: { user_id: string; role: string }) => row.user_id === userId)?.role;
  if (!roleOf(callerId)) return { error: "You are not in this team", status: 403 };
  if (targetId === callerId) return { userId: callerId };
  if (roleOf(callerId) !== "owner") return { error: "Only team owners can add for other members", status: 403 };
  if (!roleOf(targetId)) return { error: "That person is not in this team", status: 403 };
  return { userId: targetId };
}
