import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/paid-months", () => ({ keepPaidAmounts: vi.fn(), keepTypedCurrency: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: vi.fn() }));

import { keepPaidAmounts, keepTypedCurrency } from "@/lib/paid-months";
import { getSessionUser } from "@/lib/session";
import { seal } from "@/lib/sealed";
import { openWrite } from "@/lib/sealed-write";
import { supabaseAdmin } from "@/lib/supabase";
import { DELETE, PATCH } from "./route";

const update = vi.fn();
const eq = vi.fn();
const select = vi.fn();
const rawUpdate = vi.fn();

function save(body: unknown, reads: { data: unknown; error: { message: string } | null }[] = [], entryError: { message: string } | null = null) {
  const row = { id: "r-1", user_id: "u-1", team_id: null, currency: "TRY", start_month: "2026-09-01", amount_changes: [{ from: "2026-09-01", amount: 1000, currency: "TRY" }] };
  const read = async () => reads.shift() ?? { data: row, error: null };
  const chain = { select, eq, is: () => chain, single: read, maybeSingle: read, update: (values: object) => (rawUpdate(values), update(openWrite(values))), error: entryError };
  select.mockReturnValue(chain);
  eq.mockReturnValue(chain);
  update.mockReturnValue(chain);
  vi.mocked(supabaseAdmin).mockReturnValue({ from: () => chain } as unknown as ReturnType<typeof supabaseAdmin>);
  const req = new Request("http://localhost/api/recurring/r-1", { method: "PATCH", body: JSON.stringify(body) });
  return PATCH(req as unknown as Parameters<typeof PATCH>[0], { params: Promise.resolve({ id: "r-1" }) });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(keepPaidAmounts).mockResolvedValue(null);
  vi.mocked(keepTypedCurrency).mockResolvedValue(null);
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

  describe("on an encrypted list of amounts", () => {
    const stored = [{ from: "2026-09-01", amount: 1000, currency: "TRY" }];
    const change = { amount: 1200, amount_currency: "TRY", amount_from: "2027-01-01" };
    const encrypted = () => {
      const row = { start_month: "2026-09-01", currency: "TRY", ...seal("recurring_payments", { amount_changes: stored }) } as Record<string, unknown>;
      return { row, reads: [{ user_id: "u-1", team_id: null }, row].map((data) => ({ data, error: null })) };
    };

    it("adds the new amount to the earlier ones", async () => {
      await save(change, encrypted().reads);
      expect(update.mock.calls[0]).toEqual([{ amount_changes: [...stored, { from: "2027-01-01", amount: 1200, currency: "TRY" }] }]);
    });

    it("writes only where the encrypted list is still the one that was read", async () => {
      const { row, reads } = encrypted();
      await save(change, reads);
      expect(eq).toHaveBeenCalledWith("amount_changes_enc", row.amount_changes_enc);
    });

    it("asks the database for the encrypted column", async () => {
      await save(change, encrypted().reads);
      expect(select.mock.calls[1][0].split(/,\s*/)).toContain("amount_changes_enc");
    });
  });

  it("answers with the plain name of an encrypted reminder", async () => {
    const reads = [{ user_id: "u-1", team_id: null }, { id: "r-1", ...seal("recurring_payments", { name: "Rent" }) }].map((data) => ({ data, error: null }));
    expect(await (await save({ name: "Rent" }, reads)).json()).toEqual({ id: "r-1", name: "Rent" });
  });

  it("empties the encrypted amounts of the first month too", async () => {
    await save({ amount: 1200, amount_currency: "TRY", amount_from: "2027-01-01" });
    expect(rawUpdate).toHaveBeenLastCalledWith({ amount: null, amount_enc: null, amounts: null, amounts_enc: null });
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

  it("keeps the currency of amounts typed earlier when the series moves to another one", async () => {
    const usd = { currency: "USD", amount: 30, amount_currency: "USD", amount_from: "2027-01-01" };
    await save(usd);
    expect(keepTypedCurrency).toHaveBeenCalledWith(expect.anything(), "r-1", "TRY");
    vi.mocked(keepTypedCurrency).mockClear();
    await save({ ...usd, currency: "TRY" });
    await save({ name: "Rent", currency: "TRY" });
    expect(keepTypedCurrency).not.toHaveBeenCalled();
    // Also without a new monthly amount: a card bill has none.
    await save({ currency: "USD" });
    expect(keepTypedCurrency).toHaveBeenCalledWith(expect.anything(), "r-1", "TRY");
    expect(update).toHaveBeenLastCalledWith({ currency: "USD" });
    update.mockClear();
    vi.mocked(keepTypedCurrency).mockResolvedValue("not kept");
    expect((await save(usd)).status).toBe(500);
    expect(update).not.toHaveBeenCalled();
  });

  it("refuses to overwrite amounts that were changed meanwhile", async () => {
    const stored = [{ from: "2026-09-01", amount: 1000, currency: "TRY" }];
    const found = (data: unknown) => ({ data, error: null });
    const reads = [found({ user_id: "u-1", team_id: null }), found({ start_month: "2026-09-01", amount_changes: stored, currency: "TRY" }), found(null)];
    expect((await save({ amount: 1200, amount_currency: "TRY", amount_from: "2027-01-01" }, reads)).status).toBe(409);
    expect(eq).toHaveBeenLastCalledWith("amount_changes", JSON.stringify(stored));
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("looks again for months paid while it was writing, and says when they could not be kept", async () => {
    vi.mocked(keepPaidAmounts).mockResolvedValueOnce(null).mockResolvedValueOnce("not kept");
    const res = await save({ amount: 1200, amount_currency: "TRY", amount_from: "2027-01-01" });
    expect([res.status, await res.json()]).toEqual([500, { error: "not kept" }]);
    expect(vi.mocked(keepPaidAmounts).mock.lastCall!.slice(3)).toEqual(["2027-01-01", expect.stringMatching(/^\d{4}-.*Z$/)]);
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

  it("refuses the owner of its team, who does not own the reminder", async () => {
    const reads = [{ user_id: "u-2", team_id: "t-1" }, { role: "owner" }].map((data) => ({ data, error: null }));
    expect((await save({ day_of_month: 15 }, reads)).status).toBe(403);
    expect(update).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/recurring/[id]", () => {
  const deleted = vi.fn();

  function remove(reminder: { user_id: string; team_id: string | null }) {
    const rows: Record<string, unknown> = { recurring_payments: reminder, team_members: { role: "owner" } };
    const from = (table: string) => {
      const read = async () => ({ data: rows[table] ?? null, error: null });
      const chain = {
        select: () => chain,
        eq: () => chain,
        single: read,
        maybeSingle: read,
        delete: () => ({
          eq: async (column: string, value: unknown) => {
            deleted(table, column, value);
            return { error: null };
          },
        }),
      };
      return chain;
    };
    vi.mocked(supabaseAdmin).mockReturnValue({ from } as unknown as ReturnType<typeof supabaseAdmin>);
    const req = new Request("http://localhost/api/recurring/r-1", { method: "DELETE" });
    return DELETE(req as unknown as Parameters<typeof DELETE>[0], { params: Promise.resolve({ id: "r-1" }) });
  }

  it("deletes the person's own reminder", async () => {
    expect((await remove({ user_id: "u-1", team_id: null })).status).toBe(200);
    expect(deleted.mock.calls).toEqual([["recurring_payments", "id", "r-1"]]);
  });

  it("403s the owner of its team, who does not own the reminder, and deletes nothing", async () => {
    expect((await remove({ user_id: "u-2", team_id: "t-1" })).status).toBe(403);
    expect(deleted).not.toHaveBeenCalled();
  });
});
