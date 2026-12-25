import { describe, expect, it, vi } from "vitest";
import { ownsPayment } from "./payment-access";

const from = vi.fn();
function check(row: { user_id: string } | null) {
  const chain = { select: () => chain, eq: () => chain, single: async () => ({ data: row, error: null }) };
  from.mockReset().mockReturnValue(chain);
  return ownsPayment({ from } as unknown as Parameters<typeof ownsPayment>[0], "recurring_payments", "r-1", "u-1");
}

describe("ownsPayment", () => {
  it("is true only for the person it belongs to, without asking for their role in a team", async () => {
    expect(await check({ user_id: "u-1" })).toBe(true);
    expect(await check({ user_id: "u-2" })).toBe(false);
    expect(await check(null)).toBe(false);
    expect(from.mock.calls).toEqual([["recurring_payments"]]);
  });
});
