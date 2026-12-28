import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { openEach } from "@/lib/sealed";
import { getInstallments, recurringOccurrencesInRange, getCurrencySymbol } from "@/lib/payments";
import { Payment, RecurringPayment } from "@/types";
import { addDays, format } from "date-fns";
import { sendNudge } from "@/lib/nudge";
import { runNudgeCron } from "@/lib/nudge-cron";

export const dynamic = "force-dynamic";

type DueItem = {
  paymentName: string;
  amount: number | null;
  currency: string;
};

export async function GET(req: NextRequest) {
  return runNudgeCron(req, "send-reminders", sendPaymentReminders);
}

async function sendPaymentReminders() {
  const db = supabaseAdmin();
  // Tomorrow's local date components — cron fires at 18:00 UTC = 21:00 Turkey (UTC+3)
  const tomorrow = addDays(new Date(), 1);
  const tYear = tomorrow.getFullYear();
  const tMonth = tomorrow.getMonth();
  const tDay = tomorrow.getDate();
  const tomorrowStr = format(tomorrow, "dd MMMM yyyy");

  const { data: payments, error } = await db
    .from("payments")
    .select("*, overrides:payment_overrides(*)");

  if (error) throw new Error(error.message);

  const errors: string[] = [];

  const dueByUser = new Map<string, DueItem[]>();
  const addDue = (userId: string, item: DueItem) => dueByUser.set(userId, [...(dueByUser.get(userId) ?? []), item]);

  for (const raw of openEach("payments", (payments ?? []) as Payment[], errors)) {
    if (raw.paid_installments >= raw.total_installments) continue;

    const installments = getInstallments(raw);
    for (const inst of installments) {
      if (inst.isPaid) continue;
      const d = inst.dueDate;
      if (d.getFullYear() === tYear && d.getMonth() === tMonth && d.getDate() === tDay) {
        addDue(raw.user_id, { paymentName: raw.name, amount: inst.amount, currency: raw.currency ?? "TRY" });
        break; // one reminder per payment
      }
    }
  }

  // Recurring reminders due tomorrow
  const { data: recurrings, error: recurringsError } = await db
    .from("recurring_payments")
    .select("*, entries:recurring_entries(*)");
  if (recurringsError) errors.push(`recurring payments query failed: ${recurringsError.message}`);

  const dayStart = new Date(tYear, tMonth, tDay, 0, 0, 0, 0);
  const dayEnd = new Date(tYear, tMonth, tDay, 23, 59, 59, 999);

  for (const r of openEach("recurring_payments", (recurrings ?? []) as RecurringPayment[], errors)) {
    for (const occ of recurringOccurrencesInRange(r, dayStart, dayEnd)) {
      if (occ.isPaid) continue;
      addDue(r.user_id, { paymentName: r.name, amount: occ.amount, currency: occ.currency });
    }
  }

  const tomorrowMonth = format(tomorrow, "yyyy-MM");
  const pushBody = (items: DueItem[]) => {
    const lines = items.map((item) => {
      const tutar =
        item.amount == null
          ? ""
          : ` — ${getCurrencySymbol(item.currency)}${new Intl.NumberFormat("tr-TR", {
              minimumFractionDigits: 2,
            }).format(item.amount)}`;
      return `${item.paymentName}${tutar}`;
    });
    return `Yarın (${tomorrowStr}) vadesi dolan: ${lines.join(", ")}`;
  };

  const sent = await sendNudge(
    db,
    [...dueByUser.keys()],
    (userId) => ({ title: "Ödeme Hatırlatıcısı", body: pushBody(dueByUser.get(userId)!) }),
    { month: tomorrowMonth, url: `/dashboard?month=${tomorrowMonth}` }
  );
  return { date: format(tomorrow, "yyyy-MM-dd"), ...sent, errors };
}
