import { NextRequest, NextResponse } from "next/server";
import { readBank } from "@/lib/banks";
import { refuseUnlessOwn } from "@/lib/payment-access";
import { openedJson } from "@/lib/opened-json";
import { getSessionUser } from "@/lib/session";
import { sealInput } from "@/lib/sealed";
import { supabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const EDITABLE_FIELDS = ["name", "amount", "currency", "total_installments", "paid_installments"] as const;

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const body = await req.json().catch(() => null);
  const patch: Record<string, unknown> = {};
  for (const field of EDITABLE_FIELDS) {
    if (body?.[field] !== undefined) patch[field] = body[field];
  }
  const bank = readBank(body?.bank);
  if (bank === false) return NextResponse.json({ error: "Unknown bank" }, { status: 400 });
  if (bank !== undefined) patch.bank = bank;
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "No editable fields" }, { status: 400 });
  }
  const row = sealInput("payments", patch);
  if (!row) return NextResponse.json({ error: "Invalid values" }, { status: 400 });

  const db = supabaseAdmin();
  const userId = user.id;

  // Only the payment's own person may change it: the filter authorizes in the same round trip.
  const { data, error } = await db.from("payments").update(row).eq("id", id).eq("user_id", userId).select("*").maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return openedJson("PATCH /api/payments/[id]", data);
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

  const refused = await refuseUnlessOwn(db, "payments", id, userId);
  if (refused) return refused;

  const { error } = await db.from("payments").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
