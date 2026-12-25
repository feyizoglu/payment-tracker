import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase";
import { keepPaidAmounts } from "@/lib/paid-months";
import { readMonth, readMonthlyAmount } from "@/lib/monthly-amount";
import { sameJson } from "@/lib/same-json";
import { ALLOWED_CURRENCIES, cleanCurrencyAmounts, setAmountFrom, upsertDayChange } from "@/lib/payments";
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

// Change the recurring series' day-of-month, its monthly amount, or both, for `period` and every
// later month, without rewriting past months. Records the change in recurring_payments.day_changes
// and amount_changes, and clears what this month had of its own so the new values show.
// `amounts` is for this month only. Body: { period, day?, amount?, amount_currency?, amounts? }, one of
// day and amount; an amount comes with its currency.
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

  if (!(await canManage(db, id, userId))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json(); // { period, day?, amount?, amount_currency?, amounts? }
  const period = readMonth(body.period);
  if (!period) {
    return NextResponse.json({ error: "period is required" }, { status: 400 });
  }
  const amount = readMonthlyAmount(body.amount) ?? undefined;
  if (amount === false) {
    return NextResponse.json({ error: "Amount must be a positive number" }, { status: 400 });
  }
  if (amount !== undefined && !ALLOWED_CURRENCIES.includes(body.amount_currency)) {
    return NextResponse.json({ error: "amount_currency is required" }, { status: 400 });
  }
  const day = body.day === undefined && amount !== undefined ? undefined : Number(body.day);
  if (day !== undefined && (!Number.isInteger(day) || day < 1 || day > 31)) {
    return NextResponse.json({ error: "day must be an integer between 1 and 31" }, { status: 400 });
  }

  // Validate amounts BEFORE any write so a bad payload cannot leave the day-change
  // persisted while the caller receives a 400 (non-atomic partial write).
  const cleaned = cleanCurrencyAmounts(body.amounts);
  if ("error" in cleaned) {
    return NextResponse.json({ error: cleaned.error }, { status: 400 });
  }

  // Append/replace the forward changes on the series. The amount column is only named when it is used.
  const { data: row, error: readErr } = await db
    .from("recurring_payments")
    .select(amount === undefined ? "day_changes" : "day_changes, amount_changes")
    .eq("id", id)
    .single();
  if (readErr || !row) {
    return NextResponse.json({ error: readErr?.message ?? "Not found" }, { status: 404 });
  }
  // Read before the first write, so a failed read changes nothing.
  const { data: entry, error: entryReadErr } = await db
    .from("recurring_entries")
    .select("id, due_date, amount, amounts")
    .eq("recurring_id", id)
    .eq("period", period)
    .maybeSingle();
  if (entryReadErr) return NextResponse.json({ error: entryReadErr.message }, { status: 500 });

  const stored = row as unknown as RecurringPayment;
  const [year, month] = period.split("-").map(Number);
  const changes = {
    ...(day === undefined ? {} : { day_changes: upsertDayChange(stored.day_changes ?? null, period, day) }),
    ...(amount === undefined
      ? {}
      : { amount_changes: setAmountFrom(stored.amount_changes, { from: period, amount, currency: body.amount_currency }) }),
  };
  // Not this month: its new amount is what the person has just typed.
  const nextMonth = `${month === 12 ? year + 1 : year}-${String((month % 12) + 1).padStart(2, "0")}-01`;
  if (amount !== undefined) {
    const kept = await keepPaidAmounts(db, id, stored, nextMonth);
    if (kept) return NextResponse.json({ error: kept }, { status: 500 });
  }
  const startedAt = new Date().toISOString();
  const update = db.from("recurring_payments").update(changes).eq("id", id);
  const { data: updated, error: updErr } = await (amount === undefined
    ? update
    : sameJson(update, "amount_changes", stored.amount_changes)
  ).select("id");
  if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });
  if (!updated?.length) {
    return NextResponse.json({ error: "The payment was changed meanwhile. Reload and try again." }, { status: 409 });
  }
  if (amount !== undefined) {
    // A month marked paid between the first look and the write was still paid at the old amount.
    const kept = await keepPaidAmounts(db, id, stored, nextMonth, startedAt);
    if (kept) return NextResponse.json({ error: kept }, { status: 500 });
  }

  // This month must follow the new values, so drop the date or amount it had of its
  // own; persist edited amounts if provided. Only write an entry when
  // there is something to change, to avoid creating empty rows.
  const needsClear = day !== undefined && !!entry?.due_date;
  const ownAmount = entry?.amount != null || entry?.amounts != null;
  // An empty list drops the month's own amount, as the entry route does.
  const dropsOwn = ownAmount && (amount !== undefined || Array.isArray(body.amounts));
  const writesAmounts = dropsOwn || (amount === undefined && cleaned.amounts != null);
  if (needsClear || writesAmounts) {
    const entryPayload: Record<string, unknown> = { recurring_id: id, period };
    if (needsClear) entryPayload.due_date = null;
    if (writesAmounts) {
      entryPayload.amounts = amount === undefined ? cleaned.amounts : null;
      entryPayload.amount = null;
    }
    const { error: entryErr } = await db
      .from("recurring_entries")
      .upsert(entryPayload, { onConflict: "recurring_id,period" });
    if (entryErr) return NextResponse.json({ error: entryErr.message }, { status: 500 });
  }

  return NextResponse.json(changes);
}
