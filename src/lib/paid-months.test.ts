import { describe, expect, it, vi } from "vitest";
import { keepPaidAmounts, keepTypedCurrency } from "@/lib/paid-months";
import { seal } from "@/lib/sealed";
import { openWrite } from "@/lib/sealed-write";
import type { RecurringPayment } from "@/types";

const dues: RecurringPayment = {
  id: "r1", team_id: null, user_id: "u1", name: "Dues", currency: "USD", day_of_month: 1, start_month: "2026-09-01", end_month: null, created_at: "",
  amount_changes: [{ from: "2026-11-01", amount: 1000, currency: "TRY" }],
};
const update = vi.fn();

function keep(entries: unknown[], fail: { read?: string; write?: string } = {}) {
  update.mockReset();
  const filters: unknown[][] = [];
  const read = fail.read !== undefined ? { data: null, error: { message: fail.read } } : { data: entries, error: null };
  const chain = {
    select: () => chain,
    eq: (...args: unknown[]) => (filters.push(args), chain),
    is: (...args: unknown[]) => (filters.push(args), chain),
    gte: async (...args: unknown[]) => (filters.push(args), read),
    update: (row: object) => update(openWrite(row)),
    error: fail.write !== undefined ? { message: fail.write } : null,
  };
  update.mockReturnValue(chain);
  const db = { from: () => chain } as unknown as Parameters<typeof keepPaidAmounts>[0];
  return keepPaidAmounts(db, "r1", dues, "2026-10-01").then((problem) => ({ problem, filters }));
}

describe("keepPaidAmounts", () => {
  it("stores what a paid month shows, also that it was blank, and leaves its own amount alone", async () => {
    const { problem, filters } = await keep([
      { period: "2026-10-01", amount: null, amounts: null },
      { period: "2026-11-01", amount: null, amounts: null },
      { period: "2026-12-01", amount: 900, amounts: null },
      { period: "2027-01-01", amount: null, amounts: [{ currency: "TRY", amount: 5 }] },
      { period: "2027-02-01", ...seal("recurring_entries", { amount: 900, amounts: null }) },
      { period: "2027-03-01", ...seal("recurring_entries", { amount: null, amounts: [] }) },
    ]);
    expect(problem).toBeNull();
    expect(filters.slice(0, 3)).toEqual([["recurring_id", "r1"], ["is_paid", true], ["period", "2026-10-01"]]);
    expect(update.mock.calls).toEqual([[{ amounts: [] }], [{ amounts: [{ currency: "TRY", amount: 1000, kept: true }] }]]);
    // A month edited or marked unpaid since the read is left alone.
    expect(filters.slice(3, 10)).toEqual([
      ["recurring_id", "r1"], ["period", "2026-10-01"], ["is_paid", true],
      ["amount", null], ["amount_enc", null], ["amounts", null], ["amounts_enc", null],
    ]);
  });

  it("writes nothing without such a month, and says what failed", async () => {
    expect((await keep([])).problem).toBeNull();
    expect(update).not.toHaveBeenCalled();
    expect((await keep([], { read: "no read" })).problem).toBe("no read");
    expect((await keep([{ period: "2026-11-01", amount: null, amounts: null }], { write: "no write" })).problem).toBe("no write");
    // An error without a text is still an error.
    expect((await keep([], { read: "" })).problem).toBeTruthy();
    expect((await keep([{ period: "2026-11-01", amount: null, amounts: null }], { write: "" })).problem).toBeTruthy();
  });

  it("can look only at the months marked paid up to a moment", async () => {
    const lte = vi.fn().mockResolvedValue({ data: [], error: null });
    const chain = { select: () => chain, eq: () => chain, gte: () => ({ lte }) };
    const db = { from: () => chain } as unknown as Parameters<typeof keepPaidAmounts>[0];
    expect(await keepPaidAmounts(db, "r1", dues, "2026-10-01", "2026-12-25T10:00:00Z")).toBeNull();
    expect(lte).toHaveBeenCalledWith("paid_at", "2026-12-25T10:00:00Z");
  });

  it("reads the encrypted form of the amounts too", async () => {
    const select = vi.fn<(columns: string) => unknown>();
    const chain = { select, eq: () => chain, gte: async () => ({ data: [], error: null }) };
    select.mockReturnValue(chain);
    await keepPaidAmounts({ from: () => chain } as never, "r1", dues, "2026-10-01");
    expect(select.mock.calls[0][0].split(/,\s*/)).toEqual(expect.arrayContaining(["amount_enc", "amounts_enc"]));
  });
});

describe("keepTypedCurrency", () => {
  function run(read: unknown, writeError: { message: string } | null = null) {
    const write = vi.fn();
    const filters: unknown[][] = [];
    const writing = { eq: (...a: unknown[]) => (filters.push(a), writing), is: (...a: unknown[]) => (filters.push(a), writing), error: writeError };
    const reading = { select: () => reading, eq: async () => read, update: (row: unknown) => (write(openWrite(row)), writing) };
    const db = { from: () => reading } as unknown as Parameters<typeof keepTypedCurrency>[0];
    return keepTypedCurrency(db, "r1", "TRY").then((problem) => ({ problem, write, filters }));
  }
  const found = { data: [{ period: "2026-10-01", amount: 500 }], error: null };

  it("turns a typed amount into a line in the old currency, unless it changed meanwhile", async () => {
    const { problem, write, filters } = await run(found);
    expect(problem).toBeNull();
    expect(write.mock.calls).toEqual([[{ amounts: [{ currency: "TRY", amount: 500 }], amount: null }]]);
    expect(filters).toEqual([["recurring_id", "r1"], ["period", "2026-10-01"], ["amount_enc", null], ["amount", "500"], ["amounts", null], ["amounts_enc", null]]);
  });

  it("does the same for an encrypted amount, and leaves the other months alone", async () => {
    const typed = seal("recurring_entries", { amount: 500, amounts: null });
    const { write, filters } = await run({
      data: [
        { period: "2026-10-01", ...typed },
        { period: "2026-11-01", ...seal("recurring_entries", { amount: null, amounts: null }) },
        { period: "2026-12-01", ...seal("recurring_entries", { amount: null, amounts: [{ currency: "USD", amount: 5 }] }) },
      ],
      error: null,
    });
    expect(write.mock.calls).toEqual([[{ amounts: [{ currency: "TRY", amount: 500 }], amount: null }]]);
    expect(filters.slice(0, 3)).toEqual([["recurring_id", "r1"], ["period", "2026-10-01"], ["amount_enc", typed.amount_enc]]);
  });

  it("reads the encrypted form of the amounts too", async () => {
    const select = vi.fn<(columns: string) => unknown>();
    const chain = { select, eq: async () => ({ data: [], error: null }) };
    select.mockReturnValue(chain);
    await keepTypedCurrency({ from: () => chain } as never, "r1", "TRY");
    expect(select.mock.calls[0][0].split(/,\s*/)).toEqual(expect.arrayContaining(["amount_enc", "amounts_enc"]));
  });

  it("says what failed", async () => {
    expect((await run({ data: null, error: { message: "no read" } })).problem).toBe("no read");
    expect((await run({ data: null, error: { message: "" } })).problem).toBeTruthy();
    expect((await run(found, { message: "no write" })).problem).toBe("no write");
    expect((await run(found, { message: "" })).problem).toBeTruthy();
  });
});
