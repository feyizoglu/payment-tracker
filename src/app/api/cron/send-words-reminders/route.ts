import type { NextRequest } from "next/server";
import { runNudgeCron } from "@/lib/nudge-cron";
import { supabaseAdmin } from "@/lib/supabase";
import { sendWordsReminders } from "@/lib/words-reminder";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  return runNudgeCron(req, "words reminders", () => sendWordsReminders(supabaseAdmin()));
}
