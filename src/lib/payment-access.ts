import { NextResponse } from "next/server";
import type { supabaseAdmin } from "@/lib/supabase";

/**
 * The reply for someone who may not change this payment, null for the person it belongs to. Nobody
 * else may, an owner of its team included. A read that fails is an error of its own, not a refusal.
 */
export async function refuseUnlessOwn(
  db: ReturnType<typeof supabaseAdmin>,
  table: "payments" | "recurring_payments",
  id: string,
  userId: string
): Promise<NextResponse | null> {
  const { data, error } = await db.from(table).select("user_id").eq("id", id).maybeSingle();
  // An id that is not a uuid (22P02) is nobody's payment.
  if (error && error.code !== "22P02") {
    console.error("payment-access refuseUnlessOwn:", error.message);
    return NextResponse.json({ error: "Could not check whose payment this is" }, { status: 500 });
  }
  return data?.user_id === userId ? null : NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

/** The reply for a new payment meant for someone else, null for one's own: only they could correct it later. */
export function refuseAddingForOther(body: { target_user_id?: string | null }, userId: string): NextResponse | null {
  if (!body.target_user_id || body.target_user_id === userId) return null;
  return NextResponse.json({ error: "You can only add your own payments" }, { status: 403 });
}
