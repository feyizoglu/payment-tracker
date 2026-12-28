import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: vi.fn() }));
vi.mock("@/lib/team-access", () => ({ addTarget: vi.fn(), teamIdsOf: vi.fn(), TEAMS_UNREADABLE: "x" }));

import { getSessionUser } from "@/lib/session";
import { seal } from "@/lib/sealed";
import { supabaseAdmin } from "@/lib/supabase";
import { teamIdsOf } from "@/lib/team-access";
import { GET } from "./route";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@x" });
  vi.mocked(teamIdsOf).mockResolvedValue([]);
});

describe("GET /api/assets", () => {
  it("lists encrypted assets with their plain name and amount", async () => {
    const user = { name: "Ann", email: "a@x", avatar_url: null, color: null };
    const data = [
      { id: "a-1", ...seal("assets", { bank_name: "Vault", amount: 1500.25 }), currency: "USD", user },
      { id: "a-2", ...seal("assets", { bank_name: "Safe", amount: 0 }), currency: "TRY", user },
    ];
    const query = { select: () => query, order: () => query, eq: async () => ({ data, error: null }) };
    vi.mocked(supabaseAdmin).mockReturnValue({ from: () => query } as never);

    const res = await GET(new Request("http://localhost/api/assets") as never);

    expect([res.status, await res.json()]).toEqual([
      200,
      [
        { id: "a-1", bank_name: "Vault", amount: 1500.25, currency: "USD", user },
        { id: "a-2", bank_name: "Safe", amount: 0, currency: "TRY", user },
      ],
    ]);
  });
});
