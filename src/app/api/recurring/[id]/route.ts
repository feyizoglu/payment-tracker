import { NextRequest, NextResponse } from "next/server";
import { readBank } from "@/lib/banks";
import { readMonth, readMonthlyAmount } from "@/lib/monthly-amount";
import { ALLOWED_CURRENCIES, setAmountFrom } from "@/lib/payments";
import { keepPaidAmounts, keepTypedCurrency } from "@/lib/paid-months";
import { sameJson } from "@/lib/same-json";
import { getSessionUser } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase";
import type { RecurringPayment } from "@/types";

export const dynamic = "force-dynamic";

async function canManage(db: ReturnType<typeof supabaseAdmin>, id: string, userId: string) {
  const { data: row } = await db
    .from("recurring_payments")
    .select("user_id, team_id")
    .eq("id", id)
    .single();
  if (!row) return false;
  if (row.user_id === userId) return true;
  if (row.team_id) {
    const { data: m } = await db
      .from("team_members")
      .select("role")
      .eq("team_id", row.team_id)
      .eq("user_id", userId)
      .single();
    return m?.role === "owner";
  }
  return false;
}

function normalizeMonth(v: string): string {
  const [y, m] = v.split("-").map(Number);
  return `${y}-${String(m).padStart(2, "0")}-01`;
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

  if (!(await canManage(db, id, userId))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const patch: Record<string, unknown> = {};
  if (body.name !== undefined) patch.name = body.name;
  if (body.currency !== undefined) patch.currency = body.currency;
  const bank = readBank(body.bank);
  if (bank === false) return NextResponse.json({ error: "Unknown bank" }, { status: 400 });
  if (bank !== undefined) patch.bank = bank;
  if (body.day_of_month !== undefined) patch.day_of_month = body.day_of_month;
  // Only an empty list: it drops the earlier changes. New ones are made by day-forward.
  if (Array.isArray(body.day_changes) && body.day_changes.length === 0) patch.day_changes = null;
  const amount = readMonthlyAmount(body.amount);
  if (amount === false) return NextResponse.json({ error: "Amount must be a positive number" }, { status: 400 });
  let amountFrom = readMonth(body.amount_from);
  let before: RecurringPayment | undefined;
  if (amount !== undefined && (!amountFrom || !ALLOWED_CURRENCIES.includes(body.amount_currency))) {
    return NextResponse.json({ error: "amount_from and amount_currency are required" }, { status: 400 });
  }
  if (amount !== undefined || body.currency !== undefined) {
    const { data: row, error: readErr } = await db
      .from("recurring_payments")
      .select(amount === undefined ? "currency" : "start_month, amount_changes, currency")
      .eq("id", id)
      .single();
    if (readErr || !row) return NextResponse.json({ error: readErr?.message ?? "Not found" }, { status: 500 });
    const stored = row as unknown as RecurringPayment;
    if (amount !== undefined && amountFrom) {
      if (amountFrom < stored.start_month) amountFrom = stored.start_month;
      const kept = await keepPaidAmounts(db, id, stored, amountFrom);
      if (kept) return NextResponse.json({ error: kept }, { status: 500 });
      patch.amount_changes = setAmountFrom(stored.amount_changes, { from: amountFrom, amount, currency: body.amount_currency });
      before = stored;
    }
    const oldCurrency = stored.currency ?? "TRY";
    if (body.currency !== undefined && (body.currency ?? "TRY") !== oldCurrency) {
      const kept = await keepTypedCurrency(db, id, oldCurrency);
      if (kept) return NextResponse.json({ error: kept }, { status: 500 });
    }
  }
  if (body.end_month !== undefined) {
    patch.end_month = body.end_month ? normalizeMonth(String(body.end_month)) : null;
  }

  const startedAt = new Date().toISOString();
  const update = db.from("recurring_payments").update(patch).eq("id", id);
  const { data, error } = await (before ? sameJson(update, "amount_changes", before.amount_changes) : update).select("*").maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "The payment was changed meanwhile. Reload and try again." }, { status: 409 });
  if (before && amountFrom) {
    // A month marked paid between the first look and the write was still paid at the old amount.
    const kept = await keepPaidAmounts(db, id, before, amountFrom, startedAt);
    if (kept) return NextResponse.json({ error: kept }, { status: 500 });
  }

  // The first month must show the new amount, so what it had of its own goes, unless it was paid.
  if (amount) {
    const { error: entryErr } = await db
      .from("recurring_entries")
      .update({ amount: null, amounts: null })
      .eq("recurring_id", id)
      .eq("period", amountFrom)
      .eq("is_paid", false);
    if (entryErr) return NextResponse.json({ error: entryErr.message }, { status: 500 });
  }
  return NextResponse.json(data);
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

  if (!(await canManage(db, id, userId))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { error } = await db.from("recurring_payments").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
