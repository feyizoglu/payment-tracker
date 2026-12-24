import type { supabaseAdmin } from "@/lib/supabase";
import { sendExpoPush, type PushMessage, type PushResult } from "@/lib/push";
import { sendWebPush, type WebPushResult } from "@/lib/web-push";

type Db = ReturnType<typeof supabaseAdmin>;

export interface NudgeResult {
  push: PushResult;
  webPush: WebPushResult;
}

/** What a tap opens: `url` on the web, the rest is the data the phone app reads. */
export interface NudgeTarget {
  url: string;
  screen?: string;
  month?: string;
  edit?: { sourceId: string; period: string; dueDate: string };
}

/** Sends one message to every phone and browser of these people, and forgets the dead addresses. */
export async function sendNudge(
  db: Db,
  userIds: string[],
  message: (userId: string) => { title: string; body: string },
  target: NudgeTarget | ((userId: string) => NudgeTarget)
): Promise<NudgeResult> {
  const result: NudgeResult = {
    push: { sent: 0, invalidTokens: [], errors: [] },
    webPush: { sent: 0, expiredEndpoints: [], errors: [] },
  };
  if (userIds.length === 0) return result;
  const targetOf = typeof target === "function" ? target : () => target;

  const { data: devices, error: devicesError } = await db
    .from("devices")
    .select("user_id, expo_push_token")
    .in("user_id", userIds);
  if (devicesError) result.push.errors.push(`devices query failed: ${devicesError.message}`);
  const messages: PushMessage[] = (devices ?? []).map((d) => {
    const { screen, month, edit } = targetOf(d.user_id);
    return {
      to: d.expo_push_token,
      ...message(d.user_id),
      data: { ...(screen && { screen }), ...(month && { month }), ...(edit && { edit }) },
    };
  });
  const expo = await sendExpoPush(messages);
  result.push = { sent: expo.sent, invalidTokens: expo.invalidTokens, errors: [...result.push.errors, ...expo.errors] };
  if (expo.invalidTokens.length > 0) {
    const { error } = await db.from("devices").delete().in("expo_push_token", expo.invalidTokens);
    if (error) result.push.errors.push(`dead-token prune failed: ${error.message}`);
  }

  const { data: subscriptions, error: subscriptionsError } = await db
    .from("web_push_subscriptions")
    .select("user_id, endpoint, p256dh, auth")
    .in("user_id", userIds);
  if (subscriptionsError) result.webPush.errors.push(`web push subscriptions query failed: ${subscriptionsError.message}`);
  const byUser = new Map<string, { endpoint: string; p256dh: string; auth: string }[]>();
  for (const sub of subscriptions ?? []) {
    byUser.set(sub.user_id, [...(byUser.get(sub.user_id) ?? []), { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth }]);
  }
  for (const [userId, subs] of byUser) {
    const web = await sendWebPush(subs, { ...message(userId), url: targetOf(userId).url });
    result.webPush.sent += web.sent;
    result.webPush.expiredEndpoints.push(...web.expiredEndpoints);
    for (const e of web.errors) if (!result.webPush.errors.includes(e)) result.webPush.errors.push(e);
  }
  if (result.webPush.expiredEndpoints.length > 0) {
    const { error } = await db.from("web_push_subscriptions").delete().in("endpoint", result.webPush.expiredEndpoints);
    if (error) result.webPush.errors.push(`expired web push prune failed: ${error.message}`);
  }
  return result;
}
