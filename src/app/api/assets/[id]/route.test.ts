import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: vi.fn() }));

import { getSessionUser } from "@/lib/session";
import { seal } from "@/lib/sealed";
import { openWrite } from "@/lib/sealed-write";
import { supabaseAdmin } from "@/lib/supabase";
import { DELETE, PATCH } from "./route";

const NOW = "2026-12-24T18:00:00.000Z";
const params = { params: Promise.resolve({ id: "a-1" }) };
const patch = (body: unknown) =>
  PATCH(new Request("http://localhost/api/assets/a-1", { method: "PATCH", body: JSON.stringify(body) }) as never, params);

function query(result: unknown) {
  const q: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const m of ["select", "eq", "update"]) q[m] = vi.fn(() => q);
  const update = q.update;
  q.update = Object.assign((row: object) => update(openWrite(row)), { mock: update.mock }) as never;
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

  it("answers with the plain name and amount of an encrypted asset", async () => {
    const stored = { id: "a-1", user_id: "u-1", ...seal("assets", { bank_name: "Vault", amount: 1500.25 }) };
    const from = vi
      .fn()
      .mockReturnValueOnce(query({ data: { user_id: "u-1", team_id: null }, error: null }))
      .mockReturnValueOnce(query({ data: stored, error: null }));
    vi.mocked(supabaseAdmin).mockReturnValue({ from } as never);

    const res = await patch({ bank_name: "Vault", amount: 1500.25 });

    expect(await res.json()).toEqual({ id: "a-1", user_id: "u-1", bank_name: "Vault", amount: 1500.25 });
  });

  it("400s for a negative amount and saves nothing", async () => {
    const update = query({ data: {}, error: null });
    const from = vi
      .fn()
      .mockReturnValueOnce(query({ data: { user_id: "u-1", team_id: null }, error: null }))
      .mockReturnValueOnce(update);
    vi.mocked(supabaseAdmin).mockReturnValue({ from } as never);

    expect((await patch({ bank_name: "Vault", amount: -1 })).status).toBe(400);
    expect(update.update.mock.calls).toEqual([]);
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

describe("DELETE /api/assets/[id]", () => {
  const remove = () => DELETE(new Request("http://localhost/api/assets/a-1", { method: "DELETE" }) as never, params);

  // Answers the access lookups in order, then records the delete.
  function serve(...lookups: unknown[]) {
    const eq = vi.fn(async () => ({ error: null }));
    const deleteRow = vi.fn(() => ({ eq }));
    const from = vi.fn(() => ({ delete: deleteRow }));
    for (const data of lookups) from.mockReturnValueOnce(query({ data, error: null }) as never);
    vi.mocked(supabaseAdmin).mockReturnValue({ from } as never);
    return { deleteRow, eq };
  }

  it.each([
    ["the person's own asset", [{ user_id: "u-1", team_id: null }]],
    ["a member's asset in a team the person owns", [{ user_id: "u-2", team_id: "t-1" }, { role: "owner" }]],
  ])("deletes %s", async (_name, lookups) => {
    const { deleteRow, eq } = serve(...lookups);
    expect((await remove()).status).toBe(200);
    expect(deleteRow).toHaveBeenCalledTimes(1);
    expect(eq.mock.calls).toEqual([["id", "a-1"]]);
  });

  it.each([
    ["another member of the team", [{ user_id: "u-2", team_id: "t-1" }, { role: "member" }]],
    ["somebody outside the team", [{ user_id: "u-2", team_id: "t-1" }, null]],
    ["anybody else, for a personal asset", [{ user_id: "u-2", team_id: null }]],
    ["an asset that does not exist", [null]],
  ])("403s for %s and deletes nothing", async (_name, lookups) => {
    const { deleteRow } = serve(...lookups);
    expect((await remove()).status).toBe(403);
    expect(deleteRow).not.toHaveBeenCalled();
  });

  it("401s without a session", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    const { deleteRow } = serve();
    expect((await remove()).status).toBe(401);
    expect(deleteRow).not.toHaveBeenCalled();
  });
});
