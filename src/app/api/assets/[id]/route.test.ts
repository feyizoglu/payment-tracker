import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: vi.fn() }));

import { getSessionUser } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase";
import { PATCH } from "./route";

const NOW = "2026-12-24T18:00:00.000Z";
const params = { params: Promise.resolve({ id: "a-1" }) };
const patch = (body: unknown) =>
  PATCH(new Request("http://localhost/api/assets/a-1", { method: "PATCH", body: JSON.stringify(body) }) as never, params);

function query(result: unknown) {
  const q: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const m of ["select", "eq", "update"]) q[m] = vi.fn(() => q);
  q.single = vi.fn(async () => result);
  return q;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(NOW) });
  vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@x" });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("PATCH /api/assets/[id]", () => {
  it("saves the name and amount and dates the asset as checked now", async () => {
    const saved = { id: "a-1", user_id: "u-1", bank_name: "Vault", amount: 1500, checked_at: NOW };
    const access = query({ data: { user_id: "u-1", team_id: null }, error: null });
    const update = query({ data: saved, error: null });
    const from = vi.fn().mockReturnValueOnce(access).mockReturnValueOnce(update);
    vi.mocked(supabaseAdmin).mockReturnValue({ from } as never);

    const res = await patch({ bank_name: "Vault", amount: 1500 });

    expect(res.status).toBe(200);
    expect(update.update.mock.calls).toEqual([[{ bank_name: "Vault", amount: 1500, checked_at: NOW }]]);
    expect(update.eq.mock.calls).toEqual([["id", "a-1"]]);
  });

  it("leaves the date alone when a team owner edits a member's asset", async () => {
    const asset = query({ data: { user_id: "u-2", team_id: "t-1" }, error: null });
    const membership = query({ data: { role: "owner" }, error: null });
    const update = query({ data: {}, error: null });
    const from = vi.fn().mockReturnValueOnce(asset).mockReturnValueOnce(membership).mockReturnValueOnce(update);
    vi.mocked(supabaseAdmin).mockReturnValue({ from } as never);

    expect((await patch({ bank_name: "Vault", amount: 1500 })).status).toBe(200);
    expect(update.update.mock.calls).toEqual([[{ bank_name: "Vault", amount: 1500 }]]);
  });

  it("403s for a member who neither owns the asset nor the team", async () => {
    const asset = query({ data: { user_id: "u-2", team_id: "t-1" }, error: null });
    const from = vi.fn().mockReturnValueOnce(asset).mockReturnValueOnce(query({ data: { role: "member" }, error: null }));
    vi.mocked(supabaseAdmin).mockReturnValue({ from } as never);

    expect((await patch({ bank_name: "Vault", amount: 1500 })).status).toBe(403);
    expect(from).toHaveBeenCalledTimes(2);
  });
});
