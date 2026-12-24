import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase";
import { deletedUserLabel } from "@/lib/delete-account";

export const dynamic = "force-dynamic";

// The caller's own profile. Mobile needs it after a cold start: the JWT is
// restored from secure storage but carries only id + email, so screens that
// key on the profile (owner-only member pickers, the settings colour) would
// stay empty until the next sign-in.
export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = supabaseAdmin();
  const { data, error } = await db
    .from("users")
    .select("id, email, name, avatar_url, color")
    .eq("id", user.id)
    // maybeSingle, not single: a missing row must reach the 404 below as
    // `data: null`, not arrive disguised as a PGRST116 query error (500).
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // A valid session whose row is gone is a 404, not a 401: the token itself is
  // fine, so answering 401 would send the client into a re-sign-in loop.
  // The code tells the phone the account is deleted, unlike a 404 from the host.
  if (!data) return NextResponse.json({ error: "User not found", code: "account_gone" }, { status: 404 });

  return NextResponse.json(data);
}

export async function PATCH(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { color } = await req.json();
  const db = supabaseAdmin();

  const { error } = await db
    .from("users")
    .update({ color })
    .eq("id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// Deletes the caller's account for good. `lang` picks the name they are left with in shared events.
export async function DELETE(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const { data, error } = await supabaseAdmin().rpc("account_delete", {
    p_user: user.id,
    p_label: deletedUserLabel(body?.lang),
  });

  if (error) {
    console.error("DELETE /api/users/me error:", error.message);
    return NextResponse.json({ error: "Could not delete the account" }, { status: 500 });
  }
  // false: a phone's token can outlive the account. It is gone, which is what was asked for.
  if (data === false) console.warn("DELETE /api/users/me: account already gone");
  return new NextResponse(null, { status: 204 });
}
