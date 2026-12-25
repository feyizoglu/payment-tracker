import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/paid-months", () => ({ keepPaidAmounts: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: vi.fn() }));

import { keepPaidAmounts } from "@/lib/paid-months";
import { getSessionUser } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase";
import { PATCH } from "./route";

const update = vi.fn();
const eq = vi.fn();

function save(body: unknown, reads: { data: unknown; error: { message: string } | null }[] = [], entryError: { message: string } | null = null) {
  const row = { id: "r-1", user_id: "u-1", team_id: null, start_month: "2026-09-01", amount_changes: [{ from: "2026-09-01", amount: 1000, currency: "TRY" }] };
  const chain = { select: () => chain, eq, single: async () => reads.shift() ?? { data: row, error: null }, update, error: entryError };
  eq.mockReturnValue(chain);
  update.mockReturnValue(chain);
  vi.mocked(supabaseAdmin).mockReturnValue({ from: () => chain } as unknown as ReturnType<typeof supabaseAdmin>);
  const req = new Request("http://localhost/api/recurring/r-1", { method: "PATCH", body: JSON.stringify(body) });
  return PATCH(req as unknown as Parameters<typeof PATCH>[0], { params: Promise.resolve({ id: "r-1" }) });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(keepPaidAmounts).mockResolvedValue(null);
  vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
});

describe("PATCH /api/recurring/[id]", () => {
  it("drops the earlier day changes when a new day for the whole series asks for it", async () => {
    expect((await save({ day_of_month: 15, day_changes: [] })).status).toBe(200);
    expect(update).toHaveBeenCalledWith({ day_of_month: 15, day_changes: null });
  });

  it("leaves the day changes alone otherwise, and takes no list of its own from the request", async () => {
    await save({ name: "Rent" });
    expect(update).toHaveBeenLastCalledWith({ name: "Rent" });
    await save({ name: "Rent", day_changes: [{ from: "2026-01-01", day: 99 }] });
    expect(update).toHaveBeenLastCalledWith({ name: "Rent" });
  });

  it("stores a known bank, clears it, and refuses any other", async () => {
    await save({ bank: "teb" });
    expect(update).toHaveBeenLastCalledWith({ bank: "teb" });
    await save({ bank: null });
    expect(update).toHaveBeenLastCalledWith({ bank: null });
    update.mockClear();
    expect((await save({ bank: "evil" })).status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it("counts a new monthly amount from the given month, never from before the start", async () => {
    await save({ amount: 1200, amount_currency: "TRY", amount_from: "2027-01-01" });
    expect(update).toHaveBeenCalledWith({ amount_changes: [{ from: "2026-09-01", amount: 1000, currency: "TRY" }, { from: "2027-01-01", amount: 1200, currency: "TRY" }] });
    await save({ amount: 1200, amount_currency: "TRY", amount_from: "2026-05-01" });
    expect(update).toHaveBeenCalledWith({ amount_changes: [{ from: "2026-09-01", amount: 1200, currency: "TRY" }] });
    await save({ amount: null, amount_currency: "TRY", amount_from: "2026-09-01" });
    expect(update).toHaveBeenLastCalledWith({ amount_changes: [] });
  });

  it("drops the amount the first month had of its own, unless it was paid, and keeps it when the monthly one is cleared", async () => {
    await save({ amount: 1200, amount_currency: "TRY", amount_from: "2027-01-01" });
    expect(update).toHaveBeenLastCalledWith({ amount: null, amounts: null });
    expect(eq.mock.calls.slice(-3)).toEqual([["recurring_id", "r-1"], ["period", "2027-01-01"], ["is_paid", false]]);
    update.mockClear();
    await save({ amount: null, amount_currency: "TRY", amount_from: "2027-01-01" });
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("keeps the earlier months' currency when the series moves to another one", async () => {
    await save({ currency: "USD", amount: 30, amount_currency: "USD", amount_from: "2027-01-01" });
    expect(update).toHaveBeenCalledWith({
      currency: "USD",
      amount_changes: [{ from: "2026-09-01", amount: 1000, currency: "TRY" }, { from: "2027-01-01", amount: 30, currency: "USD" }],
    });
  });

  it("refuses a monthly amount it cannot use, or without a month", async () => {
    expect((await save({ amount: 0, amount_currency: "TRY", amount_from: "2027-01-01" })).status).toBe(400);
    expect((await save({ amount: 5, amount_currency: "TRY" })).status).toBe(400);
    expect((await save({ amount: 5, amount_currency: "TRY", amount_from: "2027-13" })).status).toBe(400);
    expect((await save({ amount: 5, amount_currency: "??", amount_from: "2027-01" })).status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it("changes nothing when the earlier amounts cannot be read", async () => {
    const owned = { data: { user_id: "u-1", team_id: null }, error: null };
    const res = await save({ amount: 1200, amount_currency: "TRY", amount_from: "2027-01-01" }, [owned, { data: null, error: { message: "read failed" } }]);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "read failed" });
    expect(update).not.toHaveBeenCalled();
  });

  it("first keeps what the paid months from there on were paid at, and stops when that fails", async () => {
    vi.mocked(keepPaidAmounts).mockResolvedValue("not kept");
    const res = await save({ amount: 1200, amount_currency: "TRY", amount_from: "2026-05-01" });
    expect([res.status, await res.json()]).toEqual([500, { error: "not kept" }]);
    expect(keepPaidAmounts).toHaveBeenCalledWith(expect.anything(), "r-1", expect.objectContaining({ start_month: "2026-09-01" }), "2026-09-01");
    expect(update).not.toHaveBeenCalled();
  });

  it("reports it when the first month's own amount cannot be dropped", async () => {
    const res = await save({ amount: 1200, amount_currency: "TRY", amount_from: "2027-01-01" }, [], { message: "entry write failed" });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "entry write failed" });
  });

  it("refuses someone who may not change the series", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-2", email: "b@b.com" });
    expect((await save({ day_of_month: 15 })).status).toBe(403);
    expect(update).not.toHaveBeenCalled();
  });
});
