import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/session", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: vi.fn() }));

import { getSessionUser } from "@/lib/session";
import { seal } from "@/lib/sealed";
import { openWrite } from "@/lib/sealed-write";
import { supabaseAdmin } from "@/lib/supabase";
import { DELETE, PATCH } from "./route";

type Result = { data?: unknown; error?: unknown };

// Stub of the Supabase chains this handler uses. Every `.update(...)` is recorded with
// its `.eq` filters and resolves (via maybeSingle/single) to the next queued update
// result; reads resolve `.single()` to the next queued read for that table. Every
// `.delete()` is recorded with its table and `.eq` filter.
function makeDb(opts: { updates?: Result[]; reads?: Record<string, Result[]> } = {}) {
  const updates = opts.updates ?? [];
  const reads = opts.reads ?? {};
  const calls: Array<{ patch: unknown; filters: Array<[string, unknown]> }> = [];
  const deletes: Array<{ table: string; filter: [string, unknown] }> = [];
  return {
    _updates: calls,
    _deletes: deletes,
    from(table: string) {
      let call: (typeof calls)[number] | null = null;
      const next = () =>
        Promise.resolve(call ? (updates.shift() ?? { data: null, error: null }) : ((reads[table] ?? []).shift() ?? { data: null, error: null }));
      const builder = {
        update(patch: unknown) {
          call = { patch: openWrite(patch), filters: [] };
          calls.push(call);
          return builder;
        },
        delete: () => ({
          eq(col: string, val: unknown) {
            deletes.push({ table, filter: [col, val] });
            return Promise.resolve({ error: null });
          },
        }),
        select: () => builder,
        eq(col: string, val: unknown) {
          call?.filters.push([col, val]);
          return builder;
        },
        single: next,
        maybeSingle: next,
      };
      return builder;
    },
  };
}

const patch = (body: unknown) =>
  new Request("http://localhost/api/payments/p-1", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const params = { params: Promise.resolve({ id: "p-1" }) };
const row = { id: "p-1", user_id: "u-1", paid_installments: 3 };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
});

describe("PATCH /api/payments/[id]", () => {
  it("401s when unauthenticated", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    const res = await PATCH(patch({ paid_installments: 3 }) as never, params);
    expect(res.status).toBe(401);
    expect(supabaseAdmin).not.toHaveBeenCalled();
  });

  it("stores a known bank, clears it, and refuses any other", async () => {
    const db = makeDb({ updates: [{ data: row, error: null }, { data: row, error: null }] });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    await PATCH(patch({ bank: "teb" }) as never, params);
    await PATCH(patch({ bank: null }) as never, params);
    expect((await PATCH(patch({ bank: "evil" }) as never, params)).status).toBe(400);
    expect(db._updates.map((u) => u.patch)).toEqual([{ bank: "teb" }, { bank: null }]);
  });

  it("updates the creator's payment in a single filtered query", async () => {
    const db = makeDb({ updates: [{ data: row, error: null }] });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);

    const res = await PATCH(patch({ paid_installments: 3 }) as never, params);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(row);
    expect(db._updates).toEqual([
      { patch: { paid_installments: 3 }, filters: [["id", "p-1"], ["user_id", "u-1"]] },
    ]);
  });

  it("answers with the plain name and amount of an encrypted payment", async () => {
    const stored = { ...row, ...seal("payments", { name: "Car", amount: 750.5 }) };
    vi.mocked(supabaseAdmin).mockReturnValue(makeDb({ updates: [{ data: stored, error: null }] }) as never);
    const res = await PATCH(patch({ paid_installments: 3 }) as never, params);
    expect(await res.json()).toEqual({ ...row, name: "Car", amount: 750.5 });
  });

  it("400s for an amount that is not a number, and updates nothing", async () => {
    const db = makeDb({ updates: [{ data: row, error: null }] });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);
    expect((await PATCH(patch({ amount: "abc" }) as never, params)).status).toBe(400);
    expect(db._updates).toEqual([]);
  });

  it("drops fields outside the editable set, such as the owner and team", async () => {
    const db = makeDb({ updates: [{ data: row, error: null }] });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);

    await PATCH(
      patch({ name: "Car", amount: 10, currency: "USD", total_installments: 6, user_id: "u-2", team_id: "t-9", id: "x" }) as never,
      params
    );

    expect(db._updates[0].patch).toEqual({ name: "Car", amount: 10, currency: "USD", total_installments: 6 });
  });

  it("400s without touching the database when no editable field is sent", async () => {
    const res = await PATCH(patch({ user_id: "u-2" }) as never, params);
    expect(res.status).toBe(400);
    expect(supabaseAdmin).not.toHaveBeenCalled();
  });

  it("400s without touching the database when the body is not valid JSON", async () => {
    const req = new Request("http://localhost/api/payments/p-1", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: "{",
    });
    const res = await PATCH(req as never, params);
    expect(res.status).toBe(400);
    expect(supabaseAdmin).not.toHaveBeenCalled();
  });

  it("403s and tries nothing else when the payment is someone else's, also for the owner of its team", async () => {
    const db = makeDb({
      updates: [{ data: null, error: null }, { data: { ...row, user_id: "u-2" }, error: null }],
      reads: {
        payments: [{ data: { user_id: "u-2", team_id: "t-1" }, error: null }],
        team_members: [{ data: { role: "owner" }, error: null }],
      },
    });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);

    const res = await PATCH(patch({ paid_installments: 3 }) as never, params);

    expect(res.status).toBe(403);
    expect(db._updates).toEqual([{ patch: { paid_installments: 3 }, filters: [["id", "p-1"], ["user_id", "u-1"]] }]);
  });

  it("500s when the update fails", async () => {
    vi.mocked(supabaseAdmin).mockReturnValue(makeDb({ updates: [{ data: null, error: { message: "boom" } }] }) as never);
    const res = await PATCH(patch({ paid_installments: -1 }) as never, params);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "boom" });
  });
});

describe("DELETE /api/payments/[id]", () => {
  const remove = () => DELETE(new Request("http://localhost/api/payments/p-1", { method: "DELETE" }) as never, params);

  it("deletes the person's own payment", async () => {
    const db = makeDb({ reads: { payments: [{ data: { user_id: "u-1", team_id: null }, error: null }] } });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);

    expect((await remove()).status).toBe(200);
    expect(db._deletes).toEqual([{ table: "payments", filter: ["id", "p-1"] }]);
  });

  it("403s the owner of its team, who does not own the payment, and deletes nothing", async () => {
    const db = makeDb({
      reads: {
        payments: [{ data: { user_id: "u-2", team_id: "t-1" }, error: null }],
        team_members: [{ data: { role: "owner" }, error: null }],
      },
    });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);

    expect((await remove()).status).toBe(403);
    expect(db._deletes).toEqual([]);
  });
});
