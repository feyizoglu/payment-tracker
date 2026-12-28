import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/session", () => ({ getSessionUser: vi.fn() }));
// supabaseAdmin must never be constructed on the 401 path below.
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: vi.fn() }));
vi.mock("@/lib/paid-months", () => ({ keepPaidAmounts: vi.fn() }));
// Amount cleaning and day-change merging are unit-tested in payments.test.ts; mock
// them so this handler's branching (needsClear / hasAmounts / neither) is deterministic.
vi.mock("@/lib/payments", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/payments")>()),
  cleanCurrencyAmounts: vi.fn(),
  upsertDayChange: vi.fn(),
}));

import { keepPaidAmounts } from "@/lib/paid-months";
import { getSessionUser } from "@/lib/session";
import { openWrite } from "@/lib/sealed-write";
import { seal } from "@/lib/sealed";
import { supabaseAdmin } from "@/lib/supabase";
import { cleanCurrencyAmounts, upsertDayChange } from "@/lib/payments";
import { PUT } from "./route";

// Minimal stub of the Supabase fluent chain this route uses:
// - reads: `.from(t).select(...).eq(...).single()` / `.maybeSingle()` → shifts the
//   next queued result for table `t` ("recurring_payments" is read twice: ownership,
//   then day_changes; "recurring_entries" is read once via maybeSingle).
// - `.from("recurring_payments").update(payload).eq(...)` is awaited → { error }.
// - `.from("recurring_entries").upsert(payload, opts)` is awaited → { error }.
// Writes are recorded so payloads can be asserted.
function makeDb(opts: {
  reads?: Record<string, Array<{ data?: unknown; error?: unknown }>>;
  writes?: Record<string, Array<{ data?: unknown; error?: unknown }>>;
} = {}) {
  const reads = opts.reads ?? {};
  const writes = opts.writes ?? {};
  const upserts: Array<{ table: string; payload: unknown; opts: unknown }> = [];
  const updates: Array<{ table: string; payload: unknown }> = [];
  const selects: Array<{ table: string; columns: string }> = [];
  const filters: unknown[][] = [];
  const db = {
    _filters: filters,
    _upserts: upserts,
    _updates: updates,
    _selects: selects,
    from(table: string) {
      const read = () =>
        Promise.resolve((reads[table] ?? []).shift() ?? { data: null, error: null });
      const write = () =>
        Promise.resolve((writes[table] ?? []).shift() ?? { error: null });
      const builder = {
        select: (columns: string) => {
          selects.push({ table, columns });
          return builder;
        },
        eq: () => builder,
        single: read,
        maybeSingle: read,
        update: (payload: unknown) => {
          updates.push({ table, payload: openWrite(payload) });
          const done = {
            eq: (...args: unknown[]) => (filters.push(args), done),
            is: (...args: unknown[]) => (filters.push(args), done),
            select: () => write().then((result) => ({ data: [{ id: "r-1" }], ...result })),
          };
          return done;
        },
        upsert: (payload: unknown, o: unknown) => {
          upserts.push({ table, payload: openWrite(payload), opts: o });
          return write();
        },
      };
      return builder;
    },
  };
  return db;
}

const put = (body: unknown) =>
  new Request("http://localhost/api/recurring/r-1/day-forward", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const params = { params: Promise.resolve({ id: "r-1" }) };
const owner = { data: { user_id: "u-1", team_id: null }, error: null };
const dayChangesRow = { data: { day_changes: [], currency: "TRY" }, error: null };
const nextDayChanges = [{ from: "2025-05-01", day: 20 }];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(keepPaidAmounts).mockResolvedValue(null);
  vi.mocked(cleanCurrencyAmounts).mockReturnValue({ amounts: null });
  vi.mocked(upsertDayChange).mockReturnValue(nextDayChanges);
});

describe("PUT /api/recurring/[id]/day-forward", () => {
  it("401s when unauthenticated", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    const res = await PUT(put({ period: "2025-05", day: 20 }) as never, params);
    expect(res.status).toBe(401);
    expect(supabaseAdmin).not.toHaveBeenCalled();
  });

  it("403s when the series is someone else's", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    vi.mocked(supabaseAdmin).mockReturnValue(
      makeDb({
        reads: {
          recurring_payments: [{ data: { user_id: "someone-else", team_id: null }, error: null }],
        },
      }) as never
    );
    const res = await PUT(put({ period: "2025-05", day: 20 }) as never, params);
    expect(res.status).toBe(403);
  });

  it("403s the owner of its team, who does not own the series", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    const teamRow = { data: { user_id: "someone-else", team_id: "t-1" }, error: null };
    const db = makeDb({
      reads: {
        recurring_payments: [teamRow],
        team_members: [{ data: { role: "owner" }, error: null }],
      },
    });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    const res = await PUT(put({ period: "2025-05", day: 20 }) as never, params);
    expect(res.status).toBe(403);
  });

  it("400s when period is missing", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    vi.mocked(supabaseAdmin).mockReturnValue(
      makeDb({ reads: { recurring_payments: [owner] } }) as never
    );
    const res = await PUT(put({ day: 20 }) as never, params);
    expect(res.status).toBe(400);
    expect(upsertDayChange).not.toHaveBeenCalled();
  });

  it("400s when day is outside 1..31", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    vi.mocked(supabaseAdmin).mockReturnValue(
      makeDb({ reads: { recurring_payments: [owner] } }) as never
    );
    const res = await PUT(put({ period: "2025-05", day: 0 }) as never, params);
    expect(res.status).toBe(400);
  });

  it("persists and returns the merged day_changes on success", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    const db = makeDb({ reads: { recurring_payments: [owner, dayChangesRow] } });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    const res = await PUT(put({ period: "2025-05", day: 20 }) as never, params);
    expect(await res.json()).toEqual({ day_changes: nextDayChanges });
    expect(db._updates).toEqual([
      { table: "recurring_payments", payload: { day_changes: nextDayChanges } },
    ]);
  });

  it("clears this month's date override (needsClear only) when the entry has a due_date", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    const db = makeDb({
      reads: {
        recurring_payments: [owner, dayChangesRow],
        recurring_entries: [{ data: { id: "e-1", due_date: "2025-05-20" }, error: null }],
      },
    });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    const res = await PUT(put({ period: "2025-05", day: 20 }) as never, params);
    expect(res.status).toBe(200);
    // The period is normalized to the first-of-month key and only due_date is cleared.
    expect(db._upserts).toEqual([
      {
        table: "recurring_entries",
        payload: { recurring_id: "r-1", period: "2025-05-01", due_date: null },
        opts: { onConflict: "recurring_id,period" },
      },
    ]);
  });

  it("writes amounts (hasAmounts only) without touching due_date when the entry has none", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    vi.mocked(cleanCurrencyAmounts).mockReturnValue({ amounts: [{ currency: "USD", amount: 12 }] });
    const db = makeDb({
      reads: {
        recurring_payments: [owner, dayChangesRow],
        recurring_entries: [{ data: { id: "e-1", due_date: null }, error: null }],
      },
    });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    const res = await PUT(
      put({ period: "2025-05", day: 20, amounts: [{ currency: "USD", amount: 12 }] }) as never,
      params
    );
    expect(res.status).toBe(200);
    expect(db._upserts).toEqual([
      {
        table: "recurring_entries",
        payload: {
          recurring_id: "r-1",
          period: "2025-05-01",
          amounts: [{ currency: "USD", amount: 12 }],
          amount: null,
        },
        opts: { onConflict: "recurring_id,period" },
      },
    ]);
  });

  it("writes no entry (neither) when there is nothing to clear and no amounts", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    const db = makeDb({ reads: { recurring_payments: [owner, dayChangesRow] } });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    const res = await PUT(put({ period: "2025-05", day: 20 }) as never, params);
    expect(res.status).toBe(200);
    // The day-change was still recorded, but no empty recurring_entries row was created.
    expect(db._updates).toHaveLength(1);
    expect(db._upserts).toHaveLength(0);
  });

  it("changes the monthly amount alone, and drops the one this month had of its own", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    const db = makeDb({
      reads: {
        recurring_payments: [owner, dayChangesRow],
        recurring_entries: [{ data: { id: "e-1", due_date: "2025-05-20", amount: 900, amounts: null }, error: null }],
      },
    });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    const res = await PUT(put({ period: "2025-05", amount: 1200, amount_currency: "TRY" }) as never, params);
    expect(await res.json()).toEqual({ amount_changes: [{ from: "2025-05-01", amount: 1200, currency: "TRY" }] });
    expect(db._updates).toEqual([{ table: "recurring_payments", payload: { amount_changes: [{ from: "2025-05-01", amount: 1200, currency: "TRY" }] } }]);
    // The date it was moved to stays: only the amount was changed.
    expect(db._upserts.map((u) => u.payload)).toEqual([{ recurring_id: "r-1", period: "2025-05-01", amounts: null, amount: null }]);
  });

  it("keeps the earlier months' amounts by building on the stored list", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    const stored = [{ from: "2025-01-01", amount: 1000, currency: "USD" }];
    const db = makeDb({ reads: { recurring_payments: [owner, { data: { day_changes: [], amount_changes: stored, currency: "TRY" }, error: null }] } });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    await PUT(put({ period: "2025-05", amount: 1200, amount_currency: "USD" }) as never, params);
    const read = db._selects.filter((s) => s.table === "recurring_payments").at(-1);
    expect(read?.columns.split(/,\s*/)).toContain("amount_changes");
    expect(db._updates[0].payload).toEqual({ amount_changes: [...stored, { from: "2025-05-01", amount: 1200, currency: "USD" }] });
  });

  it("builds on an encrypted list, and guards it by the text that was read", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    const stored = [{ from: "2025-01-01", amount: 1000, currency: "USD" }];
    const data: Record<string, unknown> = { day_changes: [], ...seal("recurring_payments", { amount_changes: stored }) };
    const db = makeDb({ reads: { recurring_payments: [owner, { data, error: null }] } });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    await PUT(put({ period: "2025-05", amount: 1200, amount_currency: "USD" }) as never, params);
    expect(db._updates[0].payload).toEqual({ amount_changes: [...stored, { from: "2025-05-01", amount: 1200, currency: "USD" }] });
    expect(db._filters).toEqual([["id", "r-1"], ["amount_changes_enc", data.amount_changes_enc]]);
  });

  it("asks the database for the encrypted form of the series' and the month's amounts", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    const db = makeDb({ reads: { recurring_payments: [owner, dayChangesRow] } });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    await PUT(put({ period: "2025-05", amount: 1200, amount_currency: "TRY" }) as never, params);
    const columns = (table: string) => db._selects.filter((s) => s.table === table).at(-1)?.columns.split(/,\s*/);
    expect(columns("recurring_payments")).toContain("amount_changes_enc");
    expect(columns("recurring_entries")).toEqual(expect.arrayContaining(["amount_enc", "amounts_enc"]));
  });

  it("drops an encrypted amount this month had of its own", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    const own = { id: "e-1", due_date: null, ...seal("recurring_entries", { amount: 900, amounts: null }) };
    const db = makeDb({ reads: { recurring_payments: [owner, dayChangesRow], recurring_entries: [{ data: own, error: null }] } });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    await PUT(put({ period: "2025-05", amount: 1200, amount_currency: "TRY" }) as never, params);
    expect(db._upserts.map((u) => u.payload)).toEqual([{ recurring_id: "r-1", period: "2025-05-01", amounts: null, amount: null }]);
  });

  it("drops an amounts list this month had of its own", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    const own = { id: "e-1", due_date: null, amount: null, amounts: [{ currency: "TRY", amount: 900 }] };
    const db = makeDb({ reads: { recurring_payments: [owner, dayChangesRow], recurring_entries: [{ data: own, error: null }] } });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    await PUT(put({ period: "2025-05", amount: 1200, amount_currency: "TRY" }) as never, params);
    expect(db._upserts.map((u) => u.payload)).toEqual([{ recurring_id: "r-1", period: "2025-05-01", amounts: null, amount: null }]);
  });

  it("changes the day and the monthly amount in one write", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    const db = makeDb({ reads: { recurring_payments: [owner, dayChangesRow] } });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    await PUT(put({ period: "2025-05", day: 20, amount: 1200, amount_currency: "TRY" }) as never, params);
    expect(db._updates).toEqual([
      { table: "recurring_payments", payload: { day_changes: nextDayChanges, amount_changes: [{ from: "2025-05-01", amount: 1200, currency: "TRY" }] } },
    ]);
    expect(db._upserts).toHaveLength(0);
  });

  it("400s for a monthly amount that is not positive, or neither a day nor an amount", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    for (const body of [{ amount: -1 }, { amount: null }, {}, { amount: 5 }, { amount: 5, amount_currency: "??" }]) {
      const db = makeDb({ reads: { recurring_payments: [owner, dayChangesRow] } });
      vi.mocked(supabaseAdmin).mockReturnValue(db as never);
      expect((await PUT(put({ period: "2025-05", ...body }) as never, params)).status).toBe(400);
      expect(db._updates).toHaveLength(0);
    }
  });

  it("changes nothing when this month's own values cannot be read", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    const db = makeDb({ reads: { recurring_payments: [owner, dayChangesRow], recurring_entries: [{ data: null, error: { message: "read failed" } }] } });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    const res = await PUT(put({ period: "2025-05", amount: 1200, amount_currency: "TRY" }) as never, params);
    expect([res.status, await res.json()]).toEqual([500, { error: "read failed" }]);
    expect(db._updates).toHaveLength(0);
  });

  it("asks the database for the amount column only when an amount is sent, and refuses a month that is none", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    const db = makeDb({ reads: { recurring_payments: [owner, dayChangesRow, owner] } });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    await PUT(put({ period: "2025-05", day: 20 }) as never, params);
    expect(db._selects.filter((s) => s.table === "recurring_payments").at(-1)?.columns).toBe("day_changes");
    expect((await PUT(put({ period: "2025-13", day: 20 }) as never, params)).status).toBe(400);
  });

  it("keeps what the paid months after this one were paid at, and stops when that fails", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    vi.mocked(keepPaidAmounts).mockResolvedValue("not kept");
    for (const [period, next] of [["2025-05", "2025-06-01"], ["2025-12", "2026-01-01"]]) {
      const db = makeDb({ reads: { recurring_payments: [owner, dayChangesRow] } });
      vi.mocked(supabaseAdmin).mockReturnValue(db as never);
      expect((await PUT(put({ period, amount: 1200, amount_currency: "TRY" }) as never, params)).status).toBe(500);
      expect(keepPaidAmounts).toHaveBeenLastCalledWith(db, "r-1", dayChangesRow.data, next);
      expect(db._updates).toHaveLength(0);
    }
    vi.mocked(keepPaidAmounts).mockClear();
    vi.mocked(supabaseAdmin).mockReturnValue(makeDb({ reads: { recurring_payments: [owner, dayChangesRow] } }) as never);
    await PUT(put({ period: "2025-05", day: 20 }) as never, params);
    expect(keepPaidAmounts).not.toHaveBeenCalled();
  });

  it("drops the month's own amount when it was cleared along with a day change", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    const own = { data: { id: "e-1", due_date: null, amount: 900, amounts: null }, error: null };
    const db = makeDb({ reads: { recurring_payments: [owner, dayChangesRow], recurring_entries: [own] } });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    await PUT(put({ period: "2025-05", day: 20, amounts: [] }) as never, params);
    expect(db._upserts.map((u) => u.payload)).toEqual([{ recurring_id: "r-1", period: "2025-05-01", amounts: null, amount: null }]);
  });

  it("takes the currency the person saw, and refuses to overwrite amounts changed meanwhile", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    const stored = [{ from: "2025-01-01", amount: 30, currency: "USD" }];
    const row = { data: { day_changes: [], amount_changes: stored }, error: null };
    const db = makeDb({ reads: { recurring_payments: [owner, row] }, writes: { recurring_payments: [{ data: [], error: null }] } });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    const res = await PUT(put({ period: "2025-05", amount: 1200, amount_currency: "TRY" }) as never, params);
    expect(db._updates[0].payload).toEqual({ amount_changes: [...stored, { from: "2025-05-01", amount: 1200, currency: "TRY" }] });
    expect(db._filters).toEqual([["id", "r-1"], ["amount_changes_enc", null], ["amount_changes", JSON.stringify(stored)]]);
    expect(res.status).toBe(409);
    expect(db._upserts).toHaveLength(0);
  });

  it("looks again for months paid while it was writing, and says when they could not be kept", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    vi.mocked(keepPaidAmounts).mockResolvedValueOnce(null).mockResolvedValueOnce("not kept");
    const db = makeDb({ reads: { recurring_payments: [owner, dayChangesRow] } });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    const res = await PUT(put({ period: "2025-05", amount: 1200, amount_currency: "TRY" }) as never, params);
    expect([res.status, await res.json()]).toEqual([500, { error: "not kept" }]);
    expect(keepPaidAmounts).toHaveBeenLastCalledWith(db, "r-1", dayChangesRow.data, "2025-06-01", expect.stringMatching(/^\d{4}-.*Z$/));
    expect(db._updates).toHaveLength(1);
  });

  it("500s when the day_changes update fails", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    const db = makeDb({
      reads: { recurring_payments: [owner, dayChangesRow] },
      writes: { recurring_payments: [{ error: { message: "boom" } }] },
    });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    const res = await PUT(put({ period: "2025-05", day: 20 }) as never, params);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "boom" });
  });

  it("404s when the day_changes read fails after the ownership check", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    const db = makeDb({
      reads: { recurring_payments: [owner, { data: null, error: { message: "no row" } }] },
    });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    const res = await PUT(put({ period: "2025-05", day: 20 }) as never, params);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "no row" });
    // The 404 short-circuits before the day-change merge or any write.
    expect(upsertDayChange).not.toHaveBeenCalled();
    expect(db._updates).toHaveLength(0);
  });

  it("400s when cleanCurrencyAmounts rejects the amounts payload", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    vi.mocked(cleanCurrencyAmounts).mockReturnValue({ error: "bad amounts" } as never);
    const db = makeDb({ reads: { recurring_payments: [owner, dayChangesRow] } });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    const res = await PUT(
      put({ period: "2025-05", day: 20, amounts: [{ currency: "??", amount: 1 }] }) as never,
      params
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "bad amounts" });
    // Amounts are validated before any write, so nothing is persisted (atomic).
    expect(upsertDayChange).not.toHaveBeenCalled();
    expect(db._updates).toHaveLength(0);
    expect(db._upserts).toHaveLength(0);
  });

  it("500s when the recurring_entries upsert fails", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
    vi.mocked(cleanCurrencyAmounts).mockReturnValue({ amounts: [{ currency: "USD", amount: 12 }] });
    const db = makeDb({
      reads: { recurring_payments: [owner, dayChangesRow] },
      writes: { recurring_entries: [{ error: { message: "entry boom" } }] },
    });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    const res = await PUT(
      put({ period: "2025-05", day: 20, amounts: [{ currency: "USD", amount: 12 }] }) as never,
      params
    );
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "entry boom" });
  });
});
