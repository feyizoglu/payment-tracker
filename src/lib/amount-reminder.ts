import { addDays, format } from "date-fns";
import { tr } from "date-fns/locale";
import { sendNudge, type NudgeResult, type NudgeTarget } from "@/lib/nudge";
import { recurringOccurrencesInRange } from "@/lib/payments";
import { openEach } from "@/lib/sealed";
import type { supabaseAdmin } from "@/lib/supabase";
import type { Occurrence, RecurringPayment } from "@/types";

type Db = ReturnType<typeof supabaseAdmin>;

const DAYS_AHEAD = 5;
const PAGE = 1000;

export interface AmountReminderSummary extends NudgeResult {
  users: number;
  errors: string[];
}

function messageFor(due: Occurrence[]) {
  const names = due.map((o) => o.name).join(", ");
  const day = format(due[0].dueDate, "d MMMM", { locale: tr });
  return due.length === 1
    ? { title: "💳 Yaklaşan ödemeni güncelle", body: `${names}: son ödeme ${day} görünüyor, tutar boş. Tarihi ve tutarı güncelle.` }
    : { title: "💳 Yaklaşan ödemelerini güncelle", body: `${names}: son ödeme ${day} görünüyor, tutarlar boş. Tarihleri ve tutarları güncelle.` };
}

function targetFor(due: Occurrence[]): NudgeTarget {
  const month = format(due[0].dueDate, "yyyy-MM");
  const target = { month, url: `/dashboard?month=${month}` };
  if (due.length > 1) return target;
  const [{ sourceId, period, dueDate }] = due;
  return { ...target, edit: { sourceId, period: period!, dueDate: format(dueDate, "yyyy-MM-dd") } };
}

/** Five days ahead: a monthly payment that still has no amount, such as a card bill, gets its real
 * date and amount only when the statement arrives, so its owner is asked to fill them in. */
export async function sendAmountReminders(db: Db, now: Date): Promise<AmountReminderSummary> {
  const day = addDays(now, DAYS_AHEAD);
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const end = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59, 999);
  const dueByUser = new Map<string, Occurrence[]>();
  const errors: string[] = [];
  // In pages, as the API returns at most 1000 rows.
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("recurring_payments")
      .select("*, entries:recurring_entries(*)")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) {
      errors.push(`recurring payments query failed: ${error.message}`);
      break;
    }
    for (const recurring of openEach("recurring_payments", data as RecurringPayment[], errors))
      for (const o of recurringOccurrencesInRange(recurring, start, end))
        if (!o.isPaid && o.amount == null) dueByUser.set(o.user_id, [...(dueByUser.get(o.user_id) ?? []), o]);
    if (data.length < PAGE) break;
  }
  const sent = await sendNudge(
    db,
    [...dueByUser.keys()],
    (userId) => messageFor(dueByUser.get(userId)!),
    (userId) => targetFor(dueByUser.get(userId)!)
  );
  return { users: dueByUser.size, ...sent, errors };
}
