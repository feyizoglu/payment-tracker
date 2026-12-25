import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: vi.fn() }));

import { getSessionUser } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase";
import { PUT } from "./route";

const update = vi.fn();
const upsert = vi.fn();
const eq = vi.fn();

function save(body: unknown, stored: object, clearError: { message: string } | null = null) {
  const single = vi
    .fn()
    .mockResolvedValueOnce({ data: { user_id: "u-1", team_id: null }, error: null })
    .mockResolvedValue({ data: { id: "e-1", ...stored }, error: null });
  const chain = { select: () => chain, eq, single, upsert, update, error: clearError };
  eq.mockReturnValue(chain);
  update.mockReturnValue(chain);
  upsert.mockReturnValue(chain);
  vi.mocked(supabaseAdmin).mockReturnValue({ from: () => chain } as unknown as ReturnType<typeof supabaseAdmin>);
  const req = new Request("http://localhost/api/recurring/r-1/entry", { method: "PUT", body: JSON.stringify(body) });
  return PUT(req as unknown as Parameters<typeof PUT>[0], { params: Promise.resolve({ id: "r-1" }) });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
});

describe("PUT /api/recurring/[id]/entry", () => {
  const unpaid = { period: "2026-12-01", is_paid: false };

  it("ends a kept amount, or the mark that there was none, when the month is marked unpaid", async () => {
    const res = await save(unpaid, { is_paid: false, amounts: [] });
    expect(await res.json()).toEqual({ id: "e-1", is_paid: false, amounts: null });
    expect(update).toHaveBeenCalledWith({ amounts: null });
    const kept = await save(unpaid, { is_paid: false, amounts: [{ currency: "TRY", amount: 900, kept: true }] });
    expect(await kept.json()).toMatchObject({ amounts: null });
    expect(eq.mock.calls.slice(-2)).toEqual([["id", "e-1"], ["is_paid", false]]);
  });

  it("leaves a typed amount, and the mark of a month that stays paid", async () => {
    const amounts = [{ currency: "TRY", amount: 900 }];
    expect(await (await save(unpaid, { is_paid: false, amounts })).json()).toMatchObject({ amounts });
    await save({ period: "2026-12-01", is_paid: true }, { is_paid: true, amounts: [] });
    await save({ period: "2026-12-01", due_date: "2026-12-05" }, { is_paid: true, amounts: [] });
    expect(update).not.toHaveBeenCalled();
  });

  it("puts a kept amount back with the payment, and refuses one it cannot use", async () => {
    const back = (kept_amounts: unknown, is_paid = true) => save({ period: "2026-12-01", is_paid, kept_amounts }, { is_paid, amounts: null });
    await back([{ currency: "TRY", amount: 900 }]);
    expect(upsert.mock.lastCall![0]).toMatchObject({ is_paid: true, amount: null, amounts: [{ currency: "TRY", amount: 900, kept: true }] });
    await back([]);
    expect(upsert.mock.lastCall![0]).toMatchObject({ amounts: [] });
    await back([{ currency: "TRY", amount: 900 }], false);
    expect(upsert.mock.lastCall![0]).not.toHaveProperty("amounts");
    upsert.mockClear();
    expect((await back([{ currency: "??", amount: 900 }])).status).toBe(400);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("says when the mark could not be ended", async () => {
    const res = await save(unpaid, { is_paid: false, amounts: [] }, { message: "not cleared" });
    expect([res.status, await res.json()]).toEqual([500, { error: "not cleared" }]);
  });
});
