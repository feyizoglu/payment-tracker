import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/push", () => ({ sendExpoPush: vi.fn() }));
vi.mock("@/lib/web-push", () => ({ sendWebPush: vi.fn() }));

import { sendAmountReminders } from "@/lib/amount-reminder";
import { sendExpoPush } from "@/lib/push";
import { seal } from "@/lib/sealed";
import { sendWebPush } from "@/lib/web-push";
import type { RecurringEntry, RecurringPayment } from "@/types";

const NOW = new Date(2027, 0, 5, 17, 30);
const card = (over: Partial<RecurringPayment> = {}): RecurringPayment => ({
  id: "r1", team_id: null, user_id: "u1", name: "Axess", currency: "TRY", day_of_month: 10,
  start_month: "2026-01-01", end_month: null, created_at: "", entries: [], ...over,
});
const entry = (over: Partial<RecurringEntry>): RecurringEntry => ({
  id: "e1", recurring_id: "r1", period: "2027-01-01", amount: null, is_paid: false, paid_at: null, due_date: null, created_at: "", ...over,
});

const query = vi.fn();
// Every person has one phone and one browser, named after them.
function makeDb(rows: RecurringPayment[], failFrom = Infinity) {
  return {
    from: (table: string) => {
      query("from", table);
      const chain = {
        select: (columns: string) => {
          query("select", columns);
          return chain;
        },
        order: (column: string) => {
          query("order", column);
          return chain;
        },
        range: async (from: number, to: number) =>
          from >= failFrom ? { data: null, error: { message: "down" } } : { data: rows.slice(from, to + 1), error: null },
        in: async (_column: string, ids: string[]) => ({
          data: ids.map((id) => (table === "devices" ? { user_id: id, expo_push_token: id } : { user_id: id, endpoint: id, p256dh: "p", auth: "a" })),
          error: null,
        }),
      };
      return chain;
    },
  };
}
const remind = (rows: RecurringPayment[], now = NOW, failFrom?: number) => sendAmountReminders(makeDb(rows, failFrom) as never, now);
const phones = () => vi.mocked(sendExpoPush).mock.calls.flatMap(([messages]) => messages);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(sendExpoPush).mockResolvedValue({ sent: 1, invalidTokens: [], errors: [] });
  vi.mocked(sendWebPush).mockResolvedValue({ sent: 1, expiredEndpoints: [], errors: [] });
});

describe("sendAmountReminders", () => {
  it("names an encrypted payment, and sees that an encrypted amount is filled in", async () => {
    const blank = { ...card(), ...seal("recurring_payments", { name: "Axess" }), entries: [] } as unknown as RecurringPayment;
    await remind([blank]);
    expect(phones()[0].body).toContain("Axess");
    vi.mocked(sendExpoPush).mockClear();
    const filled = { ...entry({}), ...seal("recurring_entries", { amount: 900, amounts: null }) } as RecurringEntry;
    await remind([{ ...blank, entries: [filled] }]);
    expect(phones()).toEqual([]);
  });

  it("asks the owner for the date and amount of a payment due in five days, and opens it", async () => {
    const summary = await remind([card()]);
    const message = {
      title: "💳 Yaklaşan ödemeni güncelle",
      body: "Axess: son ödeme 10 Ocak görünüyor, tutar boş. Tarihi ve tutarı güncelle.",
    };
    expect(phones()).toEqual([
      { to: "u1", ...message, data: { month: "2027-01", edit: { sourceId: "r1", period: "2027-01-01", dueDate: "2027-01-10" } } },
    ]);
    expect(sendWebPush).toHaveBeenCalledWith(expect.anything(), { ...message, url: "/dashboard?month=2027-01" });
    expect(summary).toMatchObject({ users: 1, errors: [] });
  });

  it("puts one person's payments in one message that opens the month, and keeps people apart", async () => {
    await remind([card(), card({ id: "r2", name: "Bonus" }), card({ id: "r3", name: "World", user_id: "u2" })]);
    const grouped = {
      title: "💳 Yaklaşan ödemelerini güncelle",
      body: "Axess, Bonus: son ödeme 10 Ocak görünüyor, tutarlar boş. Tarihleri ve tutarları güncelle.",
    };
    expect(phones()).toMatchObject([
      { to: "u1", ...grouped },
      { to: "u2", body: expect.stringContaining("World:") },
    ]);
    expect(phones()[0].data).toEqual({ month: "2027-01" });
    expect(sendWebPush).toHaveBeenCalledWith([expect.objectContaining({ endpoint: "u1" })], { ...grouped, url: "/dashboard?month=2027-01" });
  });

  it.each([
    ["it is due in four days", card({ day_of_month: 9 })],
    ["it is due in six days", card({ day_of_month: 11 })],
    ["it has an amount", card({ entries: [entry({ amount: 1500 })] })],
    ["it has amounts in other currencies", card({ entries: [entry({ amounts: [{ currency: "USD", amount: 5 }] })] })],
    ["it is paid", card({ entries: [entry({ is_paid: true })] })],
    ["its date was moved away", card({ entries: [entry({ due_date: "2027-01-14" })] })],
    ["it has ended", card({ end_month: "2026-12-01" })],
  ])("stays quiet when %s", async (_why, row) => {
    expect((await remind([row])).users).toBe(0);
    expect(sendExpoPush).not.toHaveBeenCalled();
  });

  it("reads the recurring payments with their entries, in a fixed order", async () => {
    await remind([]);
    expect(query.mock.calls).toEqual([
      ["from", "recurring_payments"],
      ["select", "*, entries:recurring_entries(*)"],
      ["order", "id"],
    ]);
  });

  it("still asks when only another month has an amount", async () => {
    await remind([card({ entries: [entry({ period: "2026-12-01", amount: 900, is_paid: true })] })]);
    expect(phones()).toHaveLength(1);
  });

  it("goes by a moved date, and looks over the month's end", async () => {
    await remind([card({ day_of_month: 25, entries: [entry({ due_date: "2027-01-10" })] })]);
    await remind([card({ day_of_month: 2 })], new Date(2027, 0, 28, 17, 30));
    expect(phones().map((m) => m.data)).toEqual([
      { month: "2027-01", edit: { sourceId: "r1", period: "2027-01-01", dueDate: "2027-01-10" } },
      { month: "2027-02", edit: { sourceId: "r1", period: "2027-02-01", dueDate: "2027-02-02" } },
    ]);
  });

  it("reports a payment it cannot read and still reminds the others", async () => {
    const broken = { ...card({ id: "r9", user_id: "u9" }), name_enc: "v1.bad.bad" } as RecurringPayment;
    expect(await remind([broken, card()])).toMatchObject({ users: 1, errors: ["recurring_payments r9: name of row r9 cannot be decrypted"] });
    expect(phones()).toMatchObject([{ to: "u1" }]);
  });

  it("reads every page, and reports one that fails without dropping the people already read", async () => {
    const rows = [...Array.from({ length: 1000 }, (_, i) => card({ id: `q${i}`, day_of_month: 1 })), card()];
    expect((await remind(rows)).users).toBe(1);
    rows[0] = card();
    expect(await remind(rows, NOW, 1000)).toMatchObject({ users: 1, errors: ["recurring payments query failed: down"] });
  });
});
