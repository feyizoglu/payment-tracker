import { NextRequest, NextResponse } from "next/server";
import { openedJson } from "@/lib/opened-json";
import { getSessionUser } from "@/lib/session";
import { open, seal } from "@/lib/sealed";
import { supabaseAdmin } from "@/lib/supabase";
import { readBank } from "@/lib/banks";
import { readMonthlyAmount } from "@/lib/monthly-amount";
import { ALLOWED_CURRENCIES } from "@/lib/payments";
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

  const myTeamIds = await teamIdsOf(db, userId);
  if (!myTeamIds) return NextResponse.json({ error: TEAMS_UNREADABLE }, { status: 500 });

  if (teamId && !myTeamIds.includes(teamId)) {
    return NextResponse.json({ error: "You are not in this team" }, { status: 403 });
  }

  let query = db
    .from("recurring_payments")
    .select("*, entries:recurring_entries(*), added_by_user:users!recurring_payments_user_id_fkey(name, email, avatar_url)")
    .order("created_at", { ascending: true });

  if (teamId) {
    query = query.eq("team_id", teamId);
  } else if (filter === "personal") {
    query = query.eq("user_id", userId).is("team_id", null);
  } else {
    if (myTeamIds.length > 0) {
      query = query.or(`user_id.eq.${userId},team_id.in.(${myTeamIds.join(",")})`);
    } else {
      query = query.eq("user_id", userId);
    }
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return openedJson("GET /api/recurring", data);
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

  const amount = readMonthlyAmount(body.amount);
  if (amount === false) return NextResponse.json({ error: "Amount must be a positive number" }, { status: 400 });

  if (amount && !ALLOWED_CURRENCIES.includes(body.currency || "TRY")) return NextResponse.json({ error: "Unknown currency" }, { status: 400 });

  const refused = refuseAddingForOther(body, userId);
  if (refused) return refused;

  const target = await addTarget(db, userId, body);
  if ("error" in target) return NextResponse.json({ error: target.error }, { status: target.status });

  const [sy, sm, sd] = String(body.start_date).split("-").map(Number);
  const day_of_month = sd;
  const start_month = `${sy}-${String(sm).padStart(2, "0")}-01`;

  let end_month: string | null = null;
  if (body.end_month) {
    const [ey, em] = String(body.end_month).split("-").map(Number);
    end_month = `${ey}-${String(em).padStart(2, "0")}-01`;
  }

  const { data, error } = await db
    .from("recurring_payments")
    .insert(
      seal("recurring_payments", {
        user_id: target.userId,
        team_id: body.team_id || null,
        name: body.name,
        currency: body.currency || "TRY",
        ...(bank && { bank }),
        ...(amount && { amount_changes: [{ from: start_month, amount, currency: body.currency || "TRY" }] }),
        day_of_month,
        start_month,
        end_month,
      })
    )
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(open(data), { status: 201 });
}
