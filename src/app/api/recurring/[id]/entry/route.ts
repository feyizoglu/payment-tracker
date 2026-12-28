import { NextRequest, NextResponse } from "next/server";
import { refuseUnlessOwn } from "@/lib/payment-access";
import { openedJson } from "@/lib/opened-json";
import { getSessionUser } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase";
import type { EntryAmount } from "@/types";
import { cleanCurrencyAmounts, isKept } from "@/lib/payments";
import { open, sealInput, whereEmpty, whereUnchanged } from "@/lib/sealed";

export const dynamic = "force-dynamic";

function normalizePeriod(v: string): string {
  const [y, m] = v.split("-").map(Number);
  return `${y}-${String(m).padStart(2, "0")}-01`;
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params; // recurring_id
  const db = supabaseAdmin();
  const userId = user.id;

  const refused = await refuseUnlessOwn(db, "recurring_payments", id, userId);
  if (refused) return refused;

  const body = await req.json(); // { period, amount?, is_paid? }
  if (!body.period) {
    return NextResponse.json({ error: "period is required" }, { status: 400 });
  }

  const payload: Record<string, unknown> = {
    recurring_id: id,
    period: normalizePeriod(String(body.period)),
  };
  if (Array.isArray(body.amounts)) {
    // Multi-currency lines take precedence over the legacy single `amount`.
    const cleaned = cleanCurrencyAmounts(body.amounts);
    if ("error" in cleaned) {
      return NextResponse.json({ error: cleaned.error }, { status: 400 });
    }
    payload.amounts = cleaned.amounts;
    payload.amount = null;
  } else if (body.amount !== undefined) {
    payload.amount = body.amount === null || body.amount === "" ? null : Number(body.amount);
  }
  if (body.is_paid !== undefined) {
    payload.is_paid = !!body.is_paid;
    payload.paid_at = body.is_paid ? new Date().toISOString() : null;
  }
  // Undoing "unpaid" puts back the amount that ended with the payment.
  let kept: EntryAmount[] | undefined;
  if (body.is_paid === true && Array.isArray(body.kept_amounts)) {
    const cleaned = cleanCurrencyAmounts(body.kept_amounts);
    if ("error" in cleaned) {
      return NextResponse.json({ error: cleaned.error }, { status: 400 });
    }
    kept = (cleaned.amounts ?? []).map((line) => ({ ...line, kept: true }));
  }
  if (body.due_date !== undefined) {
    payload.due_date = body.due_date ? String(body.due_date) : null;
  }

  // A kept amount ends with the payment, so it goes in the same write that marks the month unpaid. One
  // left on an unpaid month does not count as what it is paid at now either. One is only put back where
  // no amount was typed meanwhile.
  if (body.is_paid !== undefined && !("amounts" in payload)) {
    const { data: row, error: readErr } = await db
      .from("recurring_entries")
      .select("is_paid, amount, amount_enc, amounts, amounts_enc")
      .eq("recurring_id", id)
      .eq("period", payload.period)
      .maybeSingle();
    if (readErr) return NextResponse.json({ error: readErr.message }, { status: 500 });
    const entry = open(row);
    const untyped = entry?.amount == null && (entry?.amounts == null || isKept(entry.amounts));
    if (!entry || !row) {
      if (kept) payload.amounts = kept;
    } else if (kept ? untyped : isKept(entry.amounts) && !(body.is_paid && entry.is_paid)) {
      const values = sealInput("recurring_entries", { ...payload, amounts: kept ?? null });
      if (!values) return NextResponse.json({ error: "Invalid values" }, { status: 400 });
      const update = db
        .from("recurring_entries")
        .update(values)
        .eq("recurring_id", id)
        .eq("period", payload.period);
      const guarded = whereUnchanged(kept ? whereEmpty(update, "amount") : update, "amounts", row);
      const { data: written, error: writeErr } = await guarded.select("*").maybeSingle();
      if (writeErr) return NextResponse.json({ error: writeErr.message }, { status: 500 });
      if (written) return openedJson("PUT /api/recurring/[id]/entry", written);
      // Another amount was typed since the read: it stays.
    }
  }

  const values = sealInput("recurring_entries", payload);
  if (!values) return NextResponse.json({ error: "Invalid values" }, { status: 400 });
  const { data, error } = await db
    .from("recurring_entries")
    .upsert(values, { onConflict: "recurring_id,period" })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return openedJson("PUT /api/recurring/[id]/entry", data);
}
