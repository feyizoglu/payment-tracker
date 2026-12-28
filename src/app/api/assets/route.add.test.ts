import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: vi.fn() }));
vi.mock("@/lib/team-access", () => ({ addTarget: vi.fn(), teamIdsOf: vi.fn(), TEAMS_UNREADABLE: "x" }));

import { getSessionUser } from "@/lib/session";
import { seal } from "@/lib/sealed";
import { openWrite } from "@/lib/sealed-write";
import { supabaseAdmin } from "@/lib/supabase";
import { addTarget } from "@/lib/team-access";
import { POST } from "./route";

const insert = vi.fn();
const add = (body: object = {}) =>
  POST(
    new Request("http://localhost/api/assets", {
      method: "POST",
      body: JSON.stringify({ bank_name: "Vault", currency: "USD", amount: 5, team_id: "t-1", ...body }),
    }) as never
  );
const row = { user_id: "u-1", team_id: "t-1", bank_name: "Vault", currency: "USD", amount: 5 };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@x" });
  insert.mockReturnValue({ select: () => ({ single: async () => ({ data: {}, error: null }) }) });
  vi.mocked(supabaseAdmin).mockReturnValue({ from: () => ({ insert: (row: object) => insert(openWrite(row)) }) } as never);
});

describe("POST /api/assets", () => {
  it("leaves the date to the database for a person's own asset", async () => {
    vi.mocked(addTarget).mockResolvedValue({ userId: "u-1" });
    expect((await add()).status).toBe(201);
    expect(insert.mock.calls).toEqual([[row]]);
  });

  it("does not date an asset added for somebody else, who has not looked at it yet", async () => {
    vi.mocked(addTarget).mockResolvedValue({ userId: "u-2" });
    expect((await add()).status).toBe(201);
    expect(insert.mock.calls).toEqual([[{ ...row, user_id: "u-2", checked_at: null }]]);
  });

  it("answers with the added asset decrypted", async () => {
    vi.mocked(addTarget).mockResolvedValue({ userId: "u-1" });
    const stored = { id: "a-1", ...seal("assets", row) };
    insert.mockReturnValue({ select: () => ({ single: async () => ({ data: stored, error: null }) }) });
    expect(await (await add()).json()).toEqual({ id: "a-1", ...row });
  });

  it("400s for a negative amount and adds nothing", async () => {
    vi.mocked(addTarget).mockResolvedValue({ userId: "u-1" });
    expect((await add({ amount: -1 })).status).toBe(400);
    expect(insert).not.toHaveBeenCalled();
  });
});
