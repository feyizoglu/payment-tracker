import { describe, it, expect, vi, beforeEach } from "vitest";
import { addDays, format } from "date-fns";

vi.mock("@/lib/supabase", () => ({ supabaseAdmin: vi.fn() }));
vi.mock("@/lib/push", () => ({ sendExpoPush: vi.fn() }));
vi.mock("@/lib/web-push", () => ({ sendWebPush: vi.fn() }));
vi.mock("@/lib/words-reminder", () => ({ sendWordsReminders: vi.fn() }));
// Mock the installment math (already unit-tested in payments.test.ts) so we can
// deterministically place a payment "due tomorrow" without reconstructing dates.
vi.mock("@/lib/payments", () => ({
  getInstallments: vi.fn(),
  recurringOccurrencesInRange: vi.fn(() => []),
  getCurrencySymbol: vi.fn(() => "₺"),
}));

import { seal } from "@/lib/sealed";
import { supabaseAdmin } from "@/lib/supabase";
import { sendExpoPush } from "@/lib/push";
import { sendWebPush } from "@/lib/web-push";
import { getCurrencySymbol, getInstallments, recurringOccurrencesInRange } from "@/lib/payments";
import { sendWordsReminders } from "@/lib/words-reminder";
import { GET } from "./route";

// Minimal stub of the Supabase fluent chain used by this route:
// - `.from(t).select(...)` is awaited directly (payments, recurring_payments) → { data, error }
// - `.from("devices").select(...).in(...)` is awaited → { data, error }
// - `.from(t).delete().in(col, vals)` records the deleted values (all tables in
//   `_deleted`, per table in `_deletedFrom`)
function makeDb(
  rowsByTable: Record<string, unknown[]>,
  errorsByTable: Record<string, { message: string }> = {},
  deleteError: { message: string } | null = null
) {
  const deleted: string[] = [];
  const deletedFrom: Record<string, string[]> = {};
  const selectedIn: Record<string, { col: string; vals: string[] }> = {};
  const db = {
    _deleted: deleted,
    _deletedFrom: deletedFrom,
    _selectedIn: selectedIn,
    from(table: string) {
      const result = {
        data: errorsByTable[table] ? null : rowsByTable[table] ?? [],
        error: errorsByTable[table] ?? null,
      };
      const selectObj = {
        then: (resolve: (v: typeof result) => unknown) => resolve(result),
        in: (col: string, vals: string[]) => {
          selectedIn[table] = { col, vals };
          const data = result.data?.filter((row) => vals.includes((row as Record<string, string>)[col])) ?? null;
          return Promise.resolve({ ...result, data });
        },
      };
      return {
        select: () => selectObj,
        delete: () => ({
          in: (_col: string, vals: string[]) => {
            deleted.push(...vals);
            (deletedFrom[table] ??= []).push(...vals);
            return Promise.resolve({ error: deleteError });
          },
        }),
      };
    },
  };
  return db;
}

const req = (auth?: string) =>
  new Request("http://localhost/api/cron/send-reminders", {
    headers: auth ? { authorization: auth } : {},
  });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(sendWebPush).mockResolvedValue({ sent: 0, expiredEndpoints: [], errors: [] });
  vi.mocked(sendWordsReminders).mockResolvedValue({
    users: 0,
    push: { sent: 0, invalidTokens: [], errors: [] },
    webPush: { sent: 0, expiredEndpoints: [], errors: [] },
    errors: [],
  });
});

describe("GET /api/cron/send-reminders", () => {
  it("401s without the CRON_SECRET bearer token", async () => {
    process.env.CRON_SECRET = "s3cret";
    const res = await GET(req("Bearer wrong") as never);
    expect(res.status).toBe(401);
    expect(supabaseAdmin).not.toHaveBeenCalled();
    expect(sendWordsReminders).not.toHaveBeenCalled();
  });

  it.each([
    ["unset", undefined],
    ["empty", ""],
  ])("401s when CRON_SECRET is %s, even for a 'Bearer undefined' header", async (_label, secret) => {
    if (secret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = secret;
    for (const auth of ["Bearer undefined", "Bearer ", undefined]) {
      const res = await GET(req(auth) as never);
      expect(res.status).toBe(401);
    }
    expect(supabaseAdmin).not.toHaveBeenCalled();
    process.env.CRON_SECRET = "s3cret";
  });

  it("pushes to due users' devices and prunes tokens Expo reports invalid", async () => {
    process.env.CRON_SECRET = "s3cret";

    // A payment for user u-1 whose single installment falls tomorrow.
    const tomorrow = addDays(new Date(), 1);
    vi.mocked(getInstallments).mockReturnValue([
      { index: 0, dueDate: tomorrow, amount: 100, isPaid: false } as never,
    ]);

    const db = makeDb({
      payments: [
        {
          id: "p-1",
          user_id: "u-1",
          name: "Kredi Kartı",
          currency: "TRY",
          paid_installments: 0,
          total_installments: 3,
        },
      ],
      recurring_payments: [],
      devices: [{ user_id: "u-1", expo_push_token: "ExponentPushToken[dead]" }],
    });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    vi.mocked(sendExpoPush).mockResolvedValue({
      sent: 0,
      invalidTokens: ["ExponentPushToken[dead]"],
      errors: [],
    });

    const res = await GET(req("Bearer s3cret") as never);
    const json = await res.json();

    // The push message body is assembled from the due item (name + formatted amount),
    // not just a static title.
    expect(sendExpoPush).toHaveBeenCalledWith([
      expect.objectContaining({
        to: "ExponentPushToken[dead]",
        title: "Ödeme Hatırlatıcısı",
        body: expect.stringContaining("Kredi Kartı — ₺100,00"),
        data: { month: expect.stringMatching(/^\d{4}-\d{2}$/) },
      }),
    ]);
    // The dead token was pruned from the devices table.
    expect(db._deleted).toEqual(["ExponentPushToken[dead]"]);
    // And the response surfaces the push summary.
    expect(json.push.invalidTokens).toContain("ExponentPushToken[dead]");
  });

  it("names an encrypted payment and a reminder in one push, and gives no email address away", async () => {
    process.env.CRON_SECRET = "s3cret";
    vi.mocked(getInstallments).mockReturnValue([{ index: 0, dueDate: addDays(new Date(), 1), amount: 100, isPaid: false } as never]);
    vi.mocked(recurringOccurrencesInRange).mockReturnValueOnce([{ isPaid: false, amount: null, currency: "TRY" } as never]);
    vi.mocked(sendExpoPush).mockResolvedValue({ sent: 1, invalidTokens: [], errors: [] });
    const db = makeDb({
      payments: [{ user_id: "u-1", paid_installments: 0, total_installments: 3, ...seal("payments", { name: "Kredi" }) }],
      recurring_payments: [{ user_id: "u-1", ...seal("recurring_payments", { name: "Aidat" }) }],
      devices: [{ user_id: "u-1", expo_push_token: "t" }],
    });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    const json = await (await GET(req("Bearer s3cret") as never)).json();
    expect(vi.mocked(sendExpoPush).mock.calls[0][0]).toMatchObject([{ body: expect.stringMatching(/: Kredi — ₺100,00, Aidat$/) }]);
    expect(Object.keys(json).sort()).toEqual(["date", "errors", "push", "webPush"]);
  });

  it("still reminds the others, and answers 500, when a payment cannot be read and the monthly ones fail to load", async () => {
    process.env.CRON_SECRET = "s3cret";
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(getInstallments).mockReturnValue([{ index: 0, dueDate: addDays(new Date(), 1), amount: 100, isPaid: false } as never]);
    vi.mocked(sendExpoPush).mockResolvedValue({ sent: 1, invalidTokens: [], errors: [] });
    const payment = { paid_installments: 0, total_installments: 3 };
    const db = makeDb(
      {
        payments: [
          { ...payment, id: "p-1", user_id: "u-1", name_enc: "v1.bad.bad" },
          { ...payment, id: "p-2", user_id: "u-2", ...seal("payments", { name: "Kredi" }) },
        ],
        devices: [{ user_id: "u-2", expo_push_token: "t" }],
      },
      { recurring_payments: { message: "down" } }
    );
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    const res = await GET(req("Bearer s3cret") as never);
    expect(res.status).toBe(500);
    expect((await res.json()).errors).toEqual(["payments p-1: name of row p-1 cannot be decrypted", "recurring payments query failed: down"]);
    expect(db._selectedIn.devices.vals).toEqual(["u-2"]);
    expect(vi.mocked(sendExpoPush).mock.calls[0][0]).toMatchObject([{ to: "t", body: expect.stringContaining("Kredi") }]);
  });

  it("answers 500 when the payments cannot be loaded", async () => {
    process.env.CRON_SECRET = "s3cret";
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(supabaseAdmin).mockReturnValue(makeDb({}, { payments: { message: "down" } }) as never);
    const res = await GET(req("Bearer s3cret") as never);
    expect([res.status, await res.json()]).toEqual([500, { error: "down" }]);
    expect(sendExpoPush).not.toHaveBeenCalled();
  });

  it("surfaces a devices-query failure in push.errors instead of swallowing it", async () => {
    process.env.CRON_SECRET = "s3cret";

    const tomorrow = addDays(new Date(), 1);
    vi.mocked(getInstallments).mockReturnValue([
      { index: 0, dueDate: tomorrow, amount: 100, isPaid: false } as never,
    ]);

    const db = makeDb(
      {
        payments: [
          {
            id: "p-1",
            user_id: "u-1",
            name: "Kredi Kartı",
            currency: "TRY",
            paid_installments: 0,
            total_installments: 3,
          },
        ],
        recurring_payments: [],
      },
      { devices: { message: "boom" } }
    );
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    vi.mocked(sendExpoPush).mockResolvedValue({ sent: 0, invalidTokens: [], errors: [] });

    const res = await GET(req("Bearer s3cret") as never);
    const json = await res.json();

    // The error must survive into the response (regression guard: pushSummary
    // is merged, not overwritten, by the sendExpoPush result).
    expect(json.push.errors).toContain("devices query failed: boom");
  });

  it("surfaces a failed dead-token prune in push.errors", async () => {
    process.env.CRON_SECRET = "s3cret";

    const tomorrow = addDays(new Date(), 1);
    vi.mocked(getInstallments).mockReturnValue([
      { index: 0, dueDate: tomorrow, amount: 100, isPaid: false } as never,
    ]);

    const db = makeDb(
      {
        payments: [
          {
            id: "p-1",
            user_id: "u-1",
            name: "Kredi Kartı",
            currency: "TRY",
            paid_installments: 0,
            total_installments: 3,
          },
        ],
        recurring_payments: [],
        devices: [{ user_id: "u-1", expo_push_token: "ExponentPushToken[dead]" }],
      },
      {},
      { message: "delete failed" }
    );
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    vi.mocked(sendExpoPush).mockResolvedValue({
      sent: 0,
      invalidTokens: ["ExponentPushToken[dead]"],
      errors: [],
    });

    const res = await GET(req("Bearer s3cret") as never);
    const json = await res.json();

    expect(json.push.errors).toContain("dead-token prune failed: delete failed");
  });
});

describe("GET /api/cron/send-reminders web push", () => {
  const duePayment = {
    id: "p-1",
    user_id: "u-1",
    name: "Kredi Kartı",
    currency: "TRY",
    paid_installments: 0,
    total_installments: 3,
  };

  beforeEach(() => {
    process.env.CRON_SECRET = "s3cret";
    vi.mocked(getInstallments).mockReturnValue([
      { index: 0, dueDate: addDays(new Date(), 1), amount: 100, isPaid: false } as never,
    ]);
    vi.mocked(sendExpoPush).mockResolvedValue({ sent: 0, invalidTokens: [], errors: [] });
  });

  it("sends only to due users' subscriptions with a dashboard link for tomorrow's month", async () => {
    const db = makeDb({
      payments: [duePayment],
      recurring_payments: [],
      devices: [],
      web_push_subscriptions: [
        { user_id: "u-1", endpoint: "https://push.example/u1", p256dh: "p1", auth: "a1" },
        { user_id: "u-2", endpoint: "https://push.example/u2", p256dh: "p2", auth: "a2" },
      ],
    });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    vi.mocked(sendWebPush).mockResolvedValue({ sent: 1, expiredEndpoints: [], errors: [] });

    const res = await GET(req("Bearer s3cret") as never);
    const json = await res.json();

    expect(db._selectedIn.web_push_subscriptions).toEqual({ col: "user_id", vals: ["u-1"] });
    expect(sendWebPush).toHaveBeenCalledTimes(1);
    const month = format(addDays(new Date(), 1), "yyyy-MM");
    expect(sendWebPush).toHaveBeenCalledWith(
      [{ endpoint: "https://push.example/u1", p256dh: "p1", auth: "a1" }],
      {
        title: "Ödeme Hatırlatıcısı",
        body: expect.stringContaining("Kredi Kartı — ₺100,00"),
        url: `/dashboard?month=${month}`,
      }
    );
    expect(json.webPush).toEqual({ sent: 1, expiredEndpoints: [], errors: [] });
    expect(json.push).toBeDefined();
    expect(db._deletedFrom.web_push_subscriptions).toBeUndefined();
  });

  it("deletes the endpoints the push service reports expired", async () => {
    const db = makeDb({
      payments: [duePayment],
      recurring_payments: [],
      devices: [],
      web_push_subscriptions: [
        { user_id: "u-1", endpoint: "https://push.example/gone", p256dh: "p1", auth: "a1" },
      ],
    });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    vi.mocked(sendWebPush).mockResolvedValue({
      sent: 0,
      expiredEndpoints: ["https://push.example/gone"],
      errors: [],
    });

    const res = await GET(req("Bearer s3cret") as never);
    const json = await res.json();

    expect(db._deletedFrom.web_push_subscriptions).toEqual(["https://push.example/gone"]);
    expect(json.webPush.expiredEndpoints).toEqual(["https://push.example/gone"]);
  });

  it("surfaces a subscriptions-query failure in webPush.errors", async () => {
    const db = makeDb(
      { payments: [duePayment], recurring_payments: [], devices: [] },
      { web_push_subscriptions: { message: "boom" } }
    );
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);

    const res = await GET(req("Bearer s3cret") as never);
    const json = await res.json();

    expect(sendWebPush).not.toHaveBeenCalled();
    expect(json.webPush.errors).toContain("web push subscriptions query failed: boom");
  });

  it("does not query or send when nobody is due tomorrow", async () => {
    vi.mocked(getInstallments).mockReturnValue([]);
    const db = makeDb({
      payments: [duePayment],
      recurring_payments: [],
      web_push_subscriptions: [
        { user_id: "u-1", endpoint: "https://push.example/u1", p256dh: "p1", auth: "a1" },
      ],
    });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);

    const res = await GET(req("Bearer s3cret") as never);
    const json = await res.json();

    expect(db._selectedIn.web_push_subscriptions).toBeUndefined();
    expect(sendWebPush).not.toHaveBeenCalled();
    expect(json.webPush).toEqual({ sent: 0, expiredEndpoints: [], errors: [] });
  });
  it("leaves the My Words nudge to its own cron on a normal run", async () => {
    const db = makeDb({
      payments: [duePayment],
      recurring_payments: [],
      web_push_subscriptions: [{ user_id: "u-1", endpoint: "https://push.example/u1", p256dh: "p1", auth: "a1" }],
    });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    const res = await GET(req("Bearer s3cret") as never);
    expect(res.status).toBe(200);
    expect(sendWebPush).toHaveBeenCalled();
    expect(sendWordsReminders).not.toHaveBeenCalled();
    expect((await res.json()).words).toBeUndefined();
  });

  it("leaves the My Words nudge to its own cron when the payments query fails", async () => {
    vi.mocked(supabaseAdmin).mockReturnValue(makeDb({}, { payments: { message: "down" } }) as never);
    const res = await GET(req("Bearer s3cret") as never);
    expect(res.status).toBe(500);
    expect(sendWordsReminders).not.toHaveBeenCalled();
    expect(await res.json()).toEqual({ error: "down" });
  });
});

describe("GET /api/cron/send-reminders web push aggregation", () => {
  const payment = (id: string, userId: string, name: string) => ({
    id,
    user_id: userId,
    name,
    currency: "TRY",
    paid_installments: 0,
    total_installments: 3,
  });

  beforeEach(() => {
    process.env.CRON_SECRET = "s3cret";
    vi.mocked(getInstallments).mockReturnValue([
      { index: 0, dueDate: addDays(new Date(), 1), amount: 100, isPaid: false } as never,
    ]);
    vi.mocked(sendExpoPush).mockResolvedValue({ sent: 0, invalidTokens: [], errors: [] });
  });

  it("surfaces a failed expired-endpoint prune in webPush.errors", async () => {
    const db = makeDb(
      {
        payments: [payment("p-1", "u-1", "Kredi Kartı")],
        recurring_payments: [],
        devices: [],
        web_push_subscriptions: [
          { user_id: "u-1", endpoint: "https://push.example/gone", p256dh: "p1", auth: "a1" },
        ],
      },
      {},
      { message: "delete failed" }
    );
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    vi.mocked(sendWebPush).mockResolvedValue({
      sent: 0,
      expiredEndpoints: ["https://push.example/gone"],
      errors: [],
    });

    const res = await GET(req("Bearer s3cret") as never);
    const json = await res.json();

    expect(json.webPush.errors).toContain("expired web push prune failed: delete failed");
  });

  it("sends once per due user with that user's subscriptions and sums the results", async () => {
    const db = makeDb({
      payments: [payment("p-1", "u-1", "Kira"), payment("p-2", "u-2", "Aidat")],
      recurring_payments: [],
      devices: [],
      web_push_subscriptions: [
        { user_id: "u-1", endpoint: "https://push.example/u1", p256dh: "p1", auth: "a1" },
        { user_id: "u-2", endpoint: "https://push.example/u2", p256dh: "p2", auth: "a2" },
      ],
    });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    vi.mocked(sendWebPush)
      .mockResolvedValueOnce({ sent: 1, expiredEndpoints: ["https://push.example/x1"], errors: [] })
      .mockResolvedValueOnce({ sent: 2, expiredEndpoints: ["https://push.example/x2"], errors: [] });

    const res = await GET(req("Bearer s3cret") as never);
    const json = await res.json();

    expect(sendWebPush).toHaveBeenCalledTimes(2);
    expect(sendWebPush).toHaveBeenNthCalledWith(
      1,
      [{ endpoint: "https://push.example/u1", p256dh: "p1", auth: "a1" }],
      expect.objectContaining({ body: expect.stringContaining("Kira") })
    );
    expect(sendWebPush).toHaveBeenNthCalledWith(
      2,
      [{ endpoint: "https://push.example/u2", p256dh: "p2", auth: "a2" }],
      expect.objectContaining({ body: expect.stringContaining("Aidat") })
    );
    expect(vi.mocked(sendWebPush).mock.calls[0][1].body).not.toContain("Aidat");
    expect(vi.mocked(sendWebPush).mock.calls[1][1].body).not.toContain("Kira");
    expect(json.webPush.sent).toBe(3);
    expect(json.webPush.expiredEndpoints).toEqual(["https://push.example/x1", "https://push.example/x2"]);
  });

  it("reports an error shared by several users only once", async () => {
    const db = makeDb({
      payments: [payment("p-1", "u-1", "Kira"), payment("p-2", "u-2", "Aidat")],
      recurring_payments: [],
      devices: [],
      web_push_subscriptions: [
        { user_id: "u-1", endpoint: "https://push.example/u1", p256dh: "p1", auth: "a1" },
        { user_id: "u-2", endpoint: "https://push.example/u2", p256dh: "p2", auth: "a2" },
      ],
    });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    vi.mocked(sendWebPush).mockResolvedValue({
      sent: 0,
      expiredEndpoints: [],
      errors: ["VAPID env not configured"],
    });

    const res = await GET(req("Bearer s3cret") as never);
    const json = await res.json();

    expect(sendWebPush).toHaveBeenCalledTimes(2);
    expect(json.webPush.errors).toEqual(["VAPID env not configured"]);
  });

  it("names a monthly payment's amount in the currency of that month", async () => {
    const dues = { id: "r-1", user_id: "u-1", name: "Dues", currency: "USD", user: { id: "u-1", name: "T", email: "a@b.com" } };
    const db = makeDb({ payments: [], recurring_payments: [dues], devices: [{ user_id: "u-1", expo_push_token: "ExponentPushToken[a]" }] });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    vi.mocked(sendExpoPush).mockResolvedValue({ sent: 1, invalidTokens: [], errors: [] });
    vi.mocked(recurringOccurrencesInRange).mockReturnValueOnce([{ amount: 1000, currency: "TRY", isPaid: false }] as never);
    await GET(req("Bearer s3cret") as never);
    expect(vi.mocked(sendExpoPush).mock.lastCall![0][0].body).toContain("Dues — ₺1.000,00");
    expect(getCurrencySymbol).toHaveBeenLastCalledWith("TRY");
  });
});
