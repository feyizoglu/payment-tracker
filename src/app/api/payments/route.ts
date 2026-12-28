import { NextRequest, NextResponse } from "next/server";
import { openedJson } from "@/lib/opened-json";
import { getSessionUser } from "@/lib/session";
import { open, sealInput } from "@/lib/sealed";
import { supabaseAdmin } from "@/lib/supabase";
import { readBank } from "@/lib/banks";
import { refuseAddingForOther } from "@/lib/payment-access";
import { addTarget, teamIdsOf, TEAMS_UNREADABLE } from "@/lib/team-access";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = supabaseAdmin();
  const { searchParams } = new URL(req.url);
  const filter = searchParams.get("filter");
  const teamId = searchParams.get("team_id") || (filter !== "all" && filter !== "personal" ? filter : null);

  const userId = user.id;

  // Get all teams this user is a member of
  const myTeamIds = await teamIdsOf(db, userId);
  if (!myTeamIds) return NextResponse.json({ error: TEAMS_UNREADABLE }, { status: 500 });

  if (teamId && !myTeamIds.includes(teamId)) {
    return NextResponse.json({ error: "You are not in this team" }, { status: 403 });
  }

  let query = db
    .from("payments")
    .select("*, overrides:payment_overrides(*), added_by_user:users!payments_user_id_fkey(name, email, avatar_url)")
    .order("start_date", { ascending: true });

  if (teamId) {
    // Show all payments for a specific team
    query = query.eq("team_id", teamId);
  } else if (filter === "personal") {
    // Only personal (no team)
    query = query.eq("user_id", userId).is("team_id", null);
  } else {
    // "all": personal + all team payments for teams user belongs to
    if (myTeamIds.length > 0) {
      query = query.or(
        `user_id.eq.${userId},team_id.in.(${myTeamIds.join(",")})`
      );
    } else {
      query = query.eq("user_id", userId);
    }
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return openedJson("GET /api/payments", data);
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = supabaseAdmin();
  const userId = user.id;

  const body = await req.json();

  const bank = readBank(body.bank);
  if (bank === false) return NextResponse.json({ error: "Unknown bank" }, { status: 400 });

  const refused = refuseAddingForOther(body, userId);
  if (refused) return refused;

  const target = await addTarget(db, userId, body);
  if ("error" in target) return NextResponse.json({ error: target.error }, { status: target.status });

  const row = sealInput("payments", {
    user_id: target.userId,
    team_id: body.team_id || null,
    name: body.name,
    amount: body.amount,
    currency: body.currency || "TRY",
    ...(bank && { bank }),
    start_date: body.start_date,
    day_of_month: new Date(body.start_date).getDate(),
    total_installments: body.total_installments,
    paid_installments: 0,
  });
  if (!row) return NextResponse.json({ error: "Invalid values" }, { status: 400 });

  const { data, error } = await db.from("payments").insert(row).select("*").single();

  if (error) {
    console.error("POST /api/payments Supabase error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(open(data), { status: 201 });
}
