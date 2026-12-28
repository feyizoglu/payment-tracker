import { NextRequest, NextResponse } from "next/server";
import { refuseUnlessOwn } from "@/lib/payment-access";
import { openedJson } from "@/lib/opened-json";
import { getSessionUser } from "@/lib/session";
import { sealInput } from "@/lib/sealed";
import { supabaseAdmin } from "@/lib/supabase";
import { cleanCurrencyAmounts } from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params; // payment_id
  const db = supabaseAdmin();
  const userId = user.id;

  const refused = await refuseUnlessOwn(db, "payments", id, userId);
  if (refused) return refused;

  const body = await req.json(); // { installment_index, due_date, amount?, amounts? }
  if (body.installment_index == null) {
    return NextResponse.json({ error: "installment_index is required" }, { status: 400 });
  }

  const due_date = body.due_date ? String(body.due_date) : null;

  // Multi-currency lines take precedence over the legacy single `amount`.
  const cleaned = cleanCurrencyAmounts(body.amounts);
  if ("error" in cleaned) {
    return NextResponse.json({ error: cleaned.error }, { status: 400 });
  }
  const amounts = cleaned.amounts;

  const amount =
    amounts != null || body.amount === null || body.amount === "" || body.amount === undefined
      ? null
      : Number(body.amount);

  // Nothing set => reset to default (delete the override row)
  if (due_date == null && amount == null && amounts == null) {
    const { error } = await db
      .from("payment_overrides")
      .delete()
      .eq("payment_id", id)
      .eq("installment_index", body.installment_index);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ reset: true });
  }

  const row = sealInput("payment_overrides", {
    payment_id: id,
    installment_index: body.installment_index,
    due_date,
    amount,
    amounts,
  });
  if (!row) return NextResponse.json({ error: "Invalid values" }, { status: 400 });

  const { data, error } = await db
    .from("payment_overrides")
    .upsert(row, { onConflict: "payment_id,installment_index" })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return openedJson("PUT /api/payments/[id]/override", data);
}
