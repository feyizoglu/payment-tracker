import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase";
import { addTarget, teamIdsOf, TEAMS_UNREADABLE } from "@/lib/team-access";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = supabaseAdmin();
  const userId = user.id;

  // Get all teams this user is a member of
  const myTeamIds = await teamIdsOf(db, userId);
  if (!myTeamIds) return NextResponse.json({ error: TEAMS_UNREADABLE }, { status: 500 });

  let query = db
    .from("assets")
    .select("*, user:users!assets_user_id_fkey(name, email, avatar_url, color)")
    .order("created_at", { ascending: false });

  if (myTeamIds.length > 0) {
    query = query.or(
      `user_id.eq.${userId},team_id.in.(${myTeamIds.join(",")})`
    );
  } else {
    query = query.eq("user_id", userId);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = supabaseAdmin();
  const userId = user.id;

  const body = await req.json();

  const target = await addTarget(db, userId, body);
  if ("error" in target) return NextResponse.json({ error: target.error }, { status: target.status });

  const { data, error } = await db
    .from("assets")
    .insert({
      user_id: target.userId,
      team_id: body.team_id || null,
      bank_name: body.bank_name,
      currency: body.currency,
      amount: body.amount,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
