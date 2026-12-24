export const DEVICES_PATH = "/api/devices";

// Expo/OS calls are injected so the decision flow stays unit-testable in node;
// push-native.ts supplies the real ones.
export interface PushDeps {
  isDevice: boolean;
  platform: "ios" | "android";
  ensureChannel: () => Promise<void>;
  getPermission: () => Promise<{ granted: boolean; canAskAgain: boolean }>;
  requestPermission: () => Promise<{ granted: boolean }>;
  getPushToken: () => Promise<string>;
  post: (path: string, body: unknown) => Promise<unknown>;
}

export type PushOutcome =
  | { kind: "registered"; token: string }
  | { kind: "denied" }
  | { kind: "unsupported" };

export async function registerForPush(deps: PushDeps): Promise<PushOutcome> {
  // Emulators cannot receive remote notifications and have no push token.
  if (!deps.isDevice) return { kind: "unsupported" };

  // Android 13+ only shows the permission prompt once a channel exists.
  await deps.ensureChannel();

  const current = await deps.getPermission();
  if (!current.granted) {
    if (!current.canAskAgain) return { kind: "denied" };
    const asked = await deps.requestPermission();
    if (!asked.granted) return { kind: "denied" };
  }

  const token = await deps.getPushToken();
  await deps.post(DEVICES_PATH, { expo_push_token: token, platform: deps.platform });
  return { kind: "registered", token };
}

export function unregisterBody(token: string) {
  return { expo_push_token: token };
}

// knownToken is null when this session's registration never finished (offline,
// failed POST) while a row from an earlier session may still exist, so ask Expo.
export async function unregisterFromPush(deps: {
  knownToken: string | null;
  isDevice: boolean;
  getPushToken: () => Promise<string>;
  del: (path: string, body: unknown) => Promise<unknown>;
}): Promise<void> {
  const token = deps.knownToken ?? (deps.isDevice ? await deps.getPushToken() : null);
  if (token) await deps.del(DEVICES_PATH, unregisterBody(token));
}

// The cron puts the due month ("yyyy-MM") in the payload; anything else is ignored.
export function monthFromNotificationData(data: unknown): string | null {
  const month = (data as { month?: unknown } | null | undefined)?.month;
  return typeof month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : null;
}

// The five-days-ahead reminder (src/lib/amount-reminder.ts) names the one payment to fill in.
export function editFromNotificationData(data: unknown): { sourceId: string; period: string; dueDate: string } | null {
  const { sourceId, period, dueDate } = ((data as { edit?: unknown } | null | undefined)?.edit ?? {}) as Record<string, unknown>;
  return typeof sourceId === "string" && typeof period === "string" && typeof dueDate === "string"
    ? { sourceId, period, dueDate }
    : null;
}

const screenOf = (data: unknown): unknown => (data as { screen?: unknown } | null | undefined)?.screen;

// The daily My Words nudge (src/lib/words-reminder.ts) asks to open the review screen.
export const opensWordsReview = (data: unknown): boolean => screenOf(data) === "words-review";

// The twice-a-month assets reminder (src/lib/assets-reminder.ts) asks to open the amounts screen.
export const opensAssetCheck = (data: unknown): boolean => screenOf(data) === "asset-check";
