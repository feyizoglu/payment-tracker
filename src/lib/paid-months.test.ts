import { describe, expect, it, vi } from "vitest";
import { keepPaidAmounts } from "@/lib/paid-months";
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
    update,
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
    ]);
    expect(problem).toBeNull();
    expect(filters.slice(0, 3)).toEqual([["recurring_id", "r1"], ["is_paid", true], ["period", "2026-10-01"]]);
    expect(update.mock.calls).toEqual([[{ amounts: [] }], [{ amounts: [{ currency: "TRY", amount: 1000, kept: true }] }]]);
    // A month edited or marked unpaid since the read is left alone.
    expect(filters.slice(3, 8)).toEqual([["recurring_id", "r1"], ["period", "2026-10-01"], ["is_paid", true], ["amount", null], ["amounts", null]]);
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
});
