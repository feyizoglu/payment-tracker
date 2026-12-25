import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { open } from "@/lib/sealed";
import { getInstallments, recurringOccurrencesInRange, getCurrencySymbol } from "@/lib/payments";
import { Payment, RecurringPayment } from "@/types";
import { addDays, format } from "date-fns";
import { sendExpoPush, type PushMessage } from "@/lib/push";
import { sendWebPush, type WebPushResult } from "@/lib/web-push";

export const dynamic = "force-dynamic";

type DueItem = {
  paymentName: string;
  amount: number | null;
  currency: string;
};

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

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

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const dueByUser = new Map<string, DueItem[]>();
  const addDue = (userId: string, item: DueItem) => dueByUser.set(userId, [...(dueByUser.get(userId) ?? []), item]);

  for (const raw of open(payments ?? []) as Payment[]) {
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
  const { data: recurrings } = await db
    .from("recurring_payments")
    .select("*, entries:recurring_entries(*)");

  const dayStart = new Date(tYear, tMonth, tDay, 0, 0, 0, 0);
  const dayEnd = new Date(tYear, tMonth, tDay, 23, 59, 59, 999);

  for (const r of open(recurrings ?? []) as RecurringPayment[]) {
    for (const occ of recurringOccurrencesInRange(r, dayStart, dayEnd)) {
      if (occ.isPaid) continue;
      addDue(r.user_id, { paymentName: r.name, amount: occ.amount, currency: occ.currency });
    }
  }

  const pushTitle = "Ödeme Hatırlatıcısı";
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

  // Push notifications to registered devices
  let pushSummary = { sent: 0, invalidTokens: [] as string[], errors: [] as string[] };
  const dueUserIds = [...dueByUser.keys()];
  if (dueUserIds.length > 0) {
    const { data: devices, error: devicesError } = await db
      .from("devices")
      .select("user_id, expo_push_token")
      .in("user_id", dueUserIds);

    if (devicesError) {
      // Surface a query failure so a broken push pipeline is distinguishable
      // from a quiet day (no devices) in the response/logs.
      pushSummary.errors.push(`devices query failed: ${devicesError.message}`);
    }

    const messages: PushMessage[] = [];
    for (const device of devices ?? []) {
      const due = dueByUser.get(device.user_id);
      if (!due) continue;
      messages.push({
        to: device.expo_push_token,
        title: pushTitle,
        body: pushBody(due),
        data: { month: tomorrowMonth },
      });
    }

    const expoResult = await sendExpoPush(messages);
    // Merge (don't overwrite): keep any devices-query error recorded above.
    pushSummary = {
      sent: expoResult.sent,
      invalidTokens: expoResult.invalidTokens,
      errors: [...pushSummary.errors, ...expoResult.errors],
    };
    if (pushSummary.invalidTokens.length > 0) {
      const { error: pruneError } = await db
        .from("devices")
        .delete()
        .in("expo_push_token", pushSummary.invalidTokens);
      if (pruneError) {
        // Surface a failed prune so dead tokens aren't silently re-sent every run.
        pushSummary.errors.push(`dead-token prune failed: ${pruneError.message}`);
      }
    }
  }

  const webPushSummary: WebPushResult = { sent: 0, expiredEndpoints: [], errors: [] };
  if (dueUserIds.length > 0) {
    const { data: subscriptions, error: subscriptionsError } = await db
      .from("web_push_subscriptions")
      .select("user_id, endpoint, p256dh, auth")
      .in("user_id", dueUserIds);

    if (subscriptionsError) {
      webPushSummary.errors.push(`web push subscriptions query failed: ${subscriptionsError.message}`);
    }

    const byUser = new Map<string, { endpoint: string; p256dh: string; auth: string }[]>();
    for (const sub of subscriptions ?? []) {
      if (!dueByUser.has(sub.user_id)) continue;
      if (!byUser.has(sub.user_id)) byUser.set(sub.user_id, []);
      byUser.get(sub.user_id)!.push({ endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth });
    }

    for (const [userId, subs] of byUser) {
      const result = await sendWebPush(subs, {
        title: pushTitle,
        body: pushBody(dueByUser.get(userId)!),
        url: `/dashboard?month=${tomorrowMonth}`,
      });
      webPushSummary.sent += result.sent;
      webPushSummary.expiredEndpoints.push(...result.expiredEndpoints);
      for (const e of result.errors) {
        if (!webPushSummary.errors.includes(e)) webPushSummary.errors.push(e);
      }
    }

    if (webPushSummary.expiredEndpoints.length > 0) {
      const { error: pruneError } = await db
        .from("web_push_subscriptions")
        .delete()
        .in("endpoint", webPushSummary.expiredEndpoints);
      if (pruneError) {
        webPushSummary.errors.push(`expired web push prune failed: ${pruneError.message}`);
      }
    }
  }

  return NextResponse.json({
    date: format(tomorrow, "yyyy-MM-dd"),
    push: pushSummary,
    webPush: webPushSummary,
  });
}
