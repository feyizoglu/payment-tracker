import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: vi.fn() }));

import { getSessionUser } from "@/lib/session";
import { openWrite } from "@/lib/sealed-write";
import { supabaseAdmin } from "@/lib/supabase";
import { PUT } from "./route";

const upsert = vi.fn();
const remove = vi.fn();

function save(body: unknown, payment: { user_id: string; team_id: string | null }) {
  const rows: Record<string, unknown> = { payments: payment, team_members: { role: "owner" } };
  const from = (table: string) => {
    const read = async () => ({ data: rows[table] ?? null, error: null });
    const chain = {
      select: () => chain,
      eq: () => chain,
      single: read,
      maybeSingle: read,
      upsert: (row: object, options: unknown) => {
        upsert(table, openWrite(row), options);
        return { select: () => ({ single: async () => ({ data: { id: "o-1", ...row }, error: null }) }) };
      },
      delete: () => {
        remove(table);
        return chain;
      },
      error: null,
    };
    return chain;
  };
  vi.mocked(supabaseAdmin).mockReturnValue({ from } as unknown as ReturnType<typeof supabaseAdmin>);
  const req = new Request("http://localhost/api/payments/p-1/override", { method: "PUT", body: JSON.stringify(body) });
  return PUT(req as unknown as Parameters<typeof PUT>[0], { params: Promise.resolve({ id: "p-1" }) });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
});

describe("PUT /api/payments/[id]/override", () => {
  it("stores an override of the person's own payment", async () => {
    const res = await save({ installment_index: 2, due_date: "2026-12-10", amount: 750 }, { user_id: "u-1", team_id: null });
    const row = { payment_id: "p-1", installment_index: 2, due_date: "2026-12-10", amount: 750, amounts: null };
    expect([res.status, await res.json()]).toEqual([200, { id: "o-1", ...row }]);
    expect(upsert.mock.calls).toEqual([["payment_overrides", row, { onConflict: "payment_id,installment_index" }]]);
  });

  it("400s for an amount that is not a number, and stores nothing", async () => {
    expect((await save({ installment_index: 2, amount: "abc" }, { user_id: "u-1", team_id: null })).status).toBe(400);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("403s the owner of its team, who does not own the payment, and neither stores nor resets an override", async () => {
    const theirs = { user_id: "u-2", team_id: "t-1" };
    expect((await save({ installment_index: 2, amount: 750 }, theirs)).status).toBe(403);
    expect((await save({ installment_index: 2 }, theirs)).status).toBe(403);
    expect(upsert).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });
});
