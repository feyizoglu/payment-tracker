import { NextRequest, NextResponse } from "next/server";
import { openedJson } from "@/lib/opened-json";
import { getSessionUser } from "@/lib/session";
import { sealInput } from "@/lib/sealed";
import { supabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

// "own" for the person's own asset, "team" for a member's asset in a team they own, else null.
async function assetAccess(
  db: ReturnType<typeof supabaseAdmin>,
  assetId: string,
  userId: string
): Promise<"own" | "team" | null> {
  const { data: asset } = await db
    .from("assets")
    .select("user_id, team_id")
    .eq("id", assetId)
    .single();

  if (!asset) return null;
  if (asset.user_id === userId) return "own";

  if (asset.team_id) {
    const { data: membership } = await db
      .from("team_members")
      .select("role")
      .eq("team_id", asset.team_id)
      .eq("user_id", userId)
      .single();
    if (membership?.role === "owner") return "team";
  }

  return null;
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const db = supabaseAdmin();
  const userId = user.id;

  const access = await assetAccess(db, id, userId);
  if (!access) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const { bank_name, amount } = body;

  // Only the owner's own look counts, or a team owner's edit would hold back their reminder.
  const row = sealInput("assets", { bank_name, amount, ...(access === "own" ? { checked_at: new Date().toISOString() } : {}) });
  if (!row) return NextResponse.json({ error: "Invalid values" }, { status: 400 });

  const { data, error } = await db
    .from("assets")
    .update(row)
    .eq("id", id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return openedJson("PATCH /api/assets/[id]", data);
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const db = supabaseAdmin();
  const userId = user.id;

  if (!(await assetAccess(db, id, userId))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { error } = await db.from("assets").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
