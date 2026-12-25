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
  if (error) {
    console.error("payment-access refuseUnlessOwn:", error.message);
    return NextResponse.json({ error: "Could not check whose payment this is" }, { status: 500 });
  }
  return data?.user_id === userId ? null : NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
