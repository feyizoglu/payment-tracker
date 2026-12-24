import type { NextRequest } from "next/server";
import { sendAssetsReminders } from "@/lib/assets-reminder";
import { runNudgeCron } from "@/lib/nudge-cron";
import { supabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  return runNudgeCron(req, "assets reminders", () => sendAssetsReminders(supabaseAdmin(), new Date()));
}
