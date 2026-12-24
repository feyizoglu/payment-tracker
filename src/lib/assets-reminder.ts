import type { supabaseAdmin } from "@/lib/supabase";
import { sendNudge, type NudgeResult } from "@/lib/nudge";

type Db = ReturnType<typeof supabaseAdmin>;

const MESSAGE = { title: "💰 Varlıklarım", body: "Varlıklarını güncelleme zamanı." };
// The phone app reads `screen` to open its own update screen.
const TARGET = { screen: "asset-check", url: "/economy/update" };
const FRESH_MS = 7 * 86_400_000;
const PAGE = 1000;

export interface AssetsReminderSummary extends NudgeResult {
  users: number;
  errors: string[];
}

/** The twice-a-month reminder to update the asset amounts. Whoever checked all of theirs in the
 * last 7 days is left alone. */
export async function sendAssetsReminders(db: Db, now: Date): Promise<AssetsReminderSummary> {
  const due = new Set<string>();
  const errors: string[] = [];
  // In pages, as the API returns at most 1000 rows.
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db.from("assets").select("user_id, checked_at").order("id").range(from, from + PAGE - 1);
    if (error) {
      errors.push(`assets query failed: ${error.message}`);
      break;
    }
    for (const { user_id, checked_at } of data)
      if (!checked_at || now.getTime() - Date.parse(checked_at) > FRESH_MS) due.add(user_id);
    if (data.length < PAGE) break;
  }
  const none: NudgeResult = {
    push: { sent: 0, invalidTokens: [], errors: [] },
    webPush: { sent: 0, expiredEndpoints: [], errors: [] },
  };
  const sent = due.size > 0 ? await sendNudge(db, [...due], () => MESSAGE, TARGET) : none;
  return { users: due.size, ...sent, errors };
}
