import { NextRequest, NextResponse } from "next/server";
import { ASSETS_CHANGED_ERROR, MAX_ASSET_AMOUNT, type CheckItem } from "@/lib/asset-check";
import { isUuid, jsonError, readJson } from "@/lib/events-api";
import { openedJson } from "@/lib/opened-json";
import { getSessionUser } from "@/lib/session";
import { open, seal, sealInput } from "@/lib/sealed";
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

  return openedJson("GET /api/assets", data);
}

const MAX_ITEMS = 500;

function parseItems(raw: unknown): CheckItem[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_ITEMS) return null;
  const items = new Map<string, CheckItem>();
  for (const entry of raw) {
    const { id, amount } = (entry ?? {}) as { id?: unknown; amount?: unknown };
    if (typeof id !== "string" || !isUuid(id)) return null;
    if (amount === undefined) items.set(id.toLowerCase(), { id });
    else if (typeof amount === "number" && amount >= 0 && amount < MAX_ASSET_AMOUNT) items.set(id.toLowerCase(), { id, amount });
    else return null;
  }
  return items.size === raw.length ? [...items.values()] : null;
}

// Saves the "update amounts" screen: the signed-in person's own assets, all of them or none.
export async function PATCH(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return jsonError(401, "Unauthorized");
  const items = parseItems((await readJson(req))?.items);
  if (!items) return jsonError(400, "Invalid items");
  const { error } = await supabaseAdmin().rpc("assets_check_sealed", {
    p_user: user.id,
    p_items: items.map(({ id, amount }) => ({ id, amount_enc: seal("assets", { amount }).amount_enc })),
  });
  if (error?.code === "P0404") return jsonError(409, ASSETS_CHANGED_ERROR);
  if (error) {
    console.error("PATCH /api/assets error:", error);
    return jsonError(500, "Internal error");
  }
  return new NextResponse(null, { status: 204 });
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

  const row = sealInput("assets", {
    user_id: target.userId,
    team_id: body.team_id || null,
    bank_name: body.bank_name,
    currency: body.currency,
    amount: body.amount,
    // The column dates a new asset as looked at now, which is not true of the member it is added for.
    ...(target.userId === userId ? {} : { checked_at: null }),
  });
  if (!row) return NextResponse.json({ error: "Invalid values" }, { status: 400 });

  const { data, error } = await db.from("assets").insert(row).select("*").single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(open(data), { status: 201 });
}
