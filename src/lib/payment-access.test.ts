import { describe, expect, it, vi } from "vitest";
import { refuseUnlessOwn } from "./payment-access";

const from = vi.fn();
const eq = vi.fn();
async function check(row: { user_id: string } | null, error: { message: string } | null = null) {
  const chain = { select: () => chain, eq, maybeSingle: async () => ({ data: row, error }) };
  from.mockReset().mockReturnValue(chain);
  eq.mockReset().mockReturnValue(chain);
  const reply = await refuseUnlessOwn({ from } as unknown as Parameters<typeof refuseUnlessOwn>[0], "recurring_payments", "r-1", "u-1");
  return reply && reply.status;
}

describe("refuseUnlessOwn", () => {
  it("lets only the person it belongs to, without asking for a role in a team", async () => {
    expect(await check({ user_id: "u-1" })).toBeNull();
    expect(await check({ user_id: "u-2" })).toBe(403);
    expect(await check(null)).toBe(403);
    expect(from.mock.calls).toEqual([["recurring_payments"]]);
    expect(eq.mock.calls).toEqual([["id", "r-1"]]);
  });

  it("does not call a failed read a refusal", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await check(null, { message: "down" })).toBe(500);
    expect(log).toHaveBeenCalledWith(expect.any(String), "down");
    log.mockRestore();
  });
});
