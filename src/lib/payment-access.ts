import type { supabaseAdmin } from "@/lib/supabase";

/** Whether this is the person's own payment. Nobody else may change it, an owner of its team included. */
export async function ownsPayment(
  db: ReturnType<typeof supabaseAdmin>,
  table: "payments" | "recurring_payments",
  id: string,
  userId: string
): Promise<boolean> {
  const { data } = await db.from(table).select("user_id").eq("id", id).single();
  return data?.user_id === userId;
}
