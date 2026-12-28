import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: vi.fn() }));

import { getSessionUser } from "@/lib/session";
import { openWrite } from "@/lib/sealed-write";
import { seal } from "@/lib/sealed";
import { supabaseAdmin } from "@/lib/supabase";
import { PUT } from "./route";

const update = vi.fn();
const upsert = vi.fn();
const eq = vi.fn();
const is = vi.fn();
const select = vi.fn();

type Reply = { data: unknown; error: { message: string } | null };

// `stored` is the month as it is; `cleared` what the write that drops a kept amount returns.
function save(
  body: unknown,
  stored: object | null,
  cleared: Reply = { data: { id: "e-1", amounts: null }, error: null },
  readError: Reply["error"] = null,
  reminder: { user_id: string; team_id: string | null } = { user_id: "u-1", team_id: null }
) {
  const single = vi
    .fn()
    .mockResolvedValue({ data: { id: "e-1", ...stored }, error: null });
  const maybeSingle = vi
    .fn()
    .mockResolvedValueOnce({ data: reminder, error: null })
    .mockResolvedValueOnce({ data: stored, error: readError })
    .mockResolvedValue(cleared);
  const chain = { select, eq, is, single, maybeSingle, upsert: (row: object, o: unknown) => upsert(openWrite(row), o), update: (row: object) => update(openWrite(row)) };
  select.mockReturnValue(chain);
  eq.mockReturnValue(chain);
  is.mockReturnValue(chain);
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

  const kept = [{ currency: "TRY", amount: 900, kept: true }];

  it("ends a kept amount, or the mark that there was none, in the write that marks the month unpaid", async () => {
    for (const amounts of [[], kept]) {
      expect(await (await save(unpaid, { is_paid: true, amounts })).json()).toEqual({ id: "e-1", amounts: null });
      expect(update).toHaveBeenLastCalledWith({ recurring_id: "r-1", period: "2026-12-01", is_paid: false, paid_at: null, amounts: null });
      expect(eq).toHaveBeenLastCalledWith("amounts", JSON.stringify(amounts));
    }
    expect(upsert).not.toHaveBeenCalled();
  });

  it("ends an encrypted kept amount, guarded by the text that was read", async () => {
    const stored = seal("recurring_entries", { amount: null, amounts: kept });
    await save(unpaid, { is_paid: true, ...stored });
    expect(update.mock.lastCall![0]).toMatchObject({ is_paid: false, amounts: null });
    expect(eq).toHaveBeenLastCalledWith("amounts_enc", stored.amounts_enc);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("answers with the decrypted month, and refuses an amount that is not a number", async () => {
    const amounts = [{ currency: "TRY", amount: 900 }];
    const res = await save(unpaid, { is_paid: false, ...seal("recurring_entries", { amounts }) });
    expect(await res.json()).toEqual({ id: "e-1", is_paid: false, amounts });
    upsert.mockClear();
    expect((await save({ period: "2026-12-01", amount: "abc" }, null)).status).toBe(400);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("refuses an amount that is not a number for a month with a kept amount too, and writes nothing", async () => {
    expect((await save({ ...unpaid, amount: "abc" }, { is_paid: true, amounts: kept })).status).toBe(400);
    expect(update).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it("reads the encrypted form of the month's amounts too", async () => {
    await save(unpaid, { is_paid: true, amounts: kept });
    expect(select.mock.calls[1][0].split(/,\s*/)).toEqual(expect.arrayContaining(["amount_enc", "amounts_enc"]));
  });

  it("drops a kept amount left on an unpaid month when it is paid again", async () => {
    await save({ period: "2026-12-01", is_paid: true }, { is_paid: false, amounts: kept });
    expect(update.mock.lastCall![0]).toMatchObject({ is_paid: true, amounts: null });
  });

  it("leaves an amount typed since the read, and marks a month without a row", async () => {
    await save(unpaid, { is_paid: true, amounts: kept }, { data: null, error: null });
    expect(upsert.mock.lastCall![0]).toEqual({ recurring_id: "r-1", period: "2026-12-01", is_paid: false, paid_at: null });
    upsert.mockClear();
    await save({ period: "2026-12-01", is_paid: true }, null);
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it("leaves a typed amount, and the mark of a month that stays paid", async () => {
    const amounts = [{ currency: "TRY", amount: 900 }];
    expect(await (await save(unpaid, { is_paid: false, amounts })).json()).toMatchObject({ amounts });
    await save({ period: "2026-12-01", is_paid: true }, { is_paid: true, amounts: [] });
    await save({ period: "2026-12-01", due_date: "2026-12-05" }, { is_paid: true, amounts: [] });
    expect(update).not.toHaveBeenCalled();
  });

  describe("undoing unpaid", () => {
    const undo = { period: "2026-12-01", is_paid: true, kept_amounts: [{ currency: "TRY", amount: 900 }] };

    it("puts a kept amount back with the payment, where the month has none", async () => {
      for (const amounts of [null, kept]) {
        expect((await save(undo, { is_paid: false, amount: null, amounts })).status).toBe(200);
        expect(update.mock.lastCall![0]).toMatchObject({ is_paid: true, amounts: kept });
      }
      expect(is.mock.calls).toEqual([
        ["amount", null], ["amount_enc", null], ["amounts_enc", null], ["amounts", null],
        ["amount", null], ["amount_enc", null], ["amounts_enc", null],
      ]);
      await save({ ...undo, kept_amounts: [] }, { is_paid: false, amount: null, amounts: null });
      expect(update.mock.lastCall![0]).toMatchObject({ amounts: [] });
      expect(upsert).not.toHaveBeenCalled();
    });

    it("answers with the month it was put back on decrypted", async () => {
      const written = { id: "e-1", is_paid: true, ...seal("recurring_entries", { amount: null, amounts: kept }) };
      const res = await save(undo, { is_paid: false, amount: null, amounts: null }, { data: written, error: null });
      expect(await res.json()).toEqual({ id: "e-1", is_paid: true, amount: null, amounts: kept });
      expect(upsert).not.toHaveBeenCalled();
    });

    it("leaves an amount typed meanwhile, before the read or after it", async () => {
      const onlyPaid = { recurring_id: "r-1", period: "2026-12-01", is_paid: true, paid_at: expect.any(String) };
      await save(undo, { is_paid: false, amount: null, amounts: [{ currency: "TRY", amount: 1300 }] });
      await save(undo, { is_paid: false, amount: 1300, amounts: null });
      expect(update).not.toHaveBeenCalled();
      await save(undo, { is_paid: false, amount: null, amounts: null }, { data: null, error: null });
      expect(upsert.mock.calls.map(([row]) => row)).toEqual([onlyPaid, onlyPaid, onlyPaid]);
    });

    it("stores it on a month without a row, and refuses one it cannot use or for an unpaid month", async () => {
      await save(undo, null);
      expect(upsert.mock.lastCall![0]).toMatchObject({ is_paid: true, amounts: kept });
      await save({ ...undo, is_paid: false }, null);
      expect(upsert.mock.lastCall![0]).not.toHaveProperty("amounts");
      upsert.mockClear();
      expect((await save({ ...undo, kept_amounts: [{ currency: "??", amount: 900 }] }, null)).status).toBe(400);
      expect(upsert).not.toHaveBeenCalled();
    });
  });

  it("403s the owner of its team, who does not own the reminder, and writes nothing", async () => {
    const theirs = { user_id: "u-2", team_id: "t-1" };
    for (const body of [unpaid, { period: "2026-12-01", amount: 900 }]) {
      expect((await save(body, { role: "owner", is_paid: true, amounts: kept }, undefined, null, theirs)).status).toBe(403);
    }
    expect(upsert).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("changes nothing when the month cannot be read, and says when the write failed", async () => {
    const unread = await save(unpaid, null, undefined, { message: "not read" });
    expect([unread.status, await unread.json()]).toEqual([500, { error: "not read" }]);
    expect(update).not.toHaveBeenCalled();
    const res = await save(unpaid, { is_paid: true, amounts: [] }, { data: null, error: { message: "not cleared" } });
    expect([res.status, await res.json()]).toEqual([500, { error: "not cleared" }]);
    expect(upsert).not.toHaveBeenCalled();
  });
});
