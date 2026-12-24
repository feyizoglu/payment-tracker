import type { supabaseAdmin } from "@/lib/supabase";
import { sendNudge, type NudgeResult } from "@/lib/nudge";

type Db = ReturnType<typeof supabaseAdmin>;

export const WORDS_REMINDER_TITLE = "📖 Kelimelerim";
export const WORDS_REMINDER_URL = "/words/review";
// The phone app reads this to open the review screen.
export const WORDS_REMINDER_SCREEN = "words-review";
const PAGE = 1000;

export const wordsReminderBody = (count: number) => `Tekrar bekleyen ${count} kelimen var. Bir tur yapalım mı?`;

export interface WordsReminderSummary extends NudgeResult {
  users: number;
  errors: string[];
}

/** How many unlearned words each user has; read in pages, as the API returns at most 1000 rows.
 * A failed page sends nothing rather than a count that is too low. */
async function unlearnedByUser(db: Db, errors: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("vocab_words")
      .select("user_id")
      .is("learned_at", null)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) {
      errors.push(`vocab words query failed: ${error.message}`);
      return new Map();
    }
    for (const row of data ?? []) counts.set(row.user_id, (counts.get(row.user_id) ?? 0) + 1);
    if (!data || data.length < PAGE) break;
  }
  return counts;
}

/** The daily nudge to review My Words, sent to every user with an unlearned word. */
export async function sendWordsReminders(db: Db): Promise<WordsReminderSummary> {
  const summary: WordsReminderSummary = {
    users: 0,
    push: { sent: 0, invalidTokens: [], errors: [] },
    webPush: { sent: 0, expiredEndpoints: [], errors: [] },
    errors: [],
  };
  const counts = await unlearnedByUser(db, summary.errors);
  const userIds = [...counts.keys()];
  summary.users = userIds.length;
  if (userIds.length === 0) return summary;

  const { push, webPush } = await sendNudge(
    db,
    userIds,
    (userId) => ({ title: WORDS_REMINDER_TITLE, body: wordsReminderBody(counts.get(userId) ?? 0) }),
    { screen: WORDS_REMINDER_SCREEN, url: WORDS_REMINDER_URL }
  );
  return { ...summary, push, webPush };
}
