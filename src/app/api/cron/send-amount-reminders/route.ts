import type { NextRequest } from "next/server";
import { sendAmountReminders } from "@/lib/amount-reminder";
import { runNudgeCron } from "@/lib/nudge-cron";
import { supabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  return runNudgeCron(req, "amount reminders", () => sendAmountReminders(supabaseAdmin(), new Date()));
}
