import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

vi.mock("@/lib/session", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: vi.fn() }));

import * as assets from "@/app/api/assets/route";
import * as payments from "@/app/api/payments/route";
import * as recurring from "@/app/api/recurring/route";
import { getSessionUser } from "@/lib/session";
import { openWrite } from "@/lib/sealed-write";
import { supabaseAdmin } from "@/lib/supabase";

interface Member {
  team_id: string;
  user_id: string;
  role: "owner" | "member";
}
const members: Member[] = [
  { team_id: "mine", user_id: "me", role: "owner" },
  { team_id: "mine", user_id: "friend", role: "member" },
  { team_id: "joined", user_id: "me", role: "member" },
  { team_id: "joined", user_id: "friend", role: "owner" },
  { team_id: "theirs", user_id: "stranger", role: "owner" },
];

// team_members answers from `members`; every other table records its filters and inserts.
function fakeDb(broken = false) {
  const reads: { table: string; filters: unknown[][] }[] = [];
  const inserts: Record<string, unknown>[] = [];
  const db = {
    from(table: string) {
      const filters: unknown[][] = [];
      let row: Record<string, unknown> | null = null;
      const answer = () => {
        if (table === "team_members") {
          if (broken) return { data: null, error: { message: "down" } };
          const data = members.filter((m) => filters.every(([op, key, value]) => (op === "eq" ? m[key as keyof Member] === value : (value as string[]).includes(m[key as keyof Member]))));
          return { data, error: null };
        }
        if (row) return { data: row, error: null };
        reads.push({ table, filters });
        return { data: [], error: null };
      };
      const query = {
        select: () => query,
        order: () => query,
        insert: (payload: Record<string, unknown>) => {
          row = payload;
          inserts.push(openWrite(payload));
          return query;
        },
        eq: (key: string, value: unknown) => (filters.push(["eq", key, value]), query),
        in: (key: string, value: unknown) => (filters.push(["in", key, value]), query),
        is: (key: string, value: unknown) => (filters.push(["is", key, value]), query),
        or: (value: string) => (filters.push(["or", value]), query),
        single: async () => {
          const { data, error } = answer();
          return { data: Array.isArray(data) ? (data[0] ?? null) : data, error };
        },
        then: (done: (value: unknown) => unknown) => Promise.resolve(answer()).then(done),
      };
      return query;
    },
  };
  vi.mocked(supabaseAdmin).mockReturnValue(db as never);
  return { reads, inserts };
}

const get = (query: string) => new Request(`http://localhost/api/x?${query}`) as NextRequest;
const post = (body: unknown) =>
  new Request("http://localhost/api/x", { method: "POST", body: JSON.stringify({ name: "Rent", start_date: "2026-12-05", ...(body as object) }) }) as NextRequest;

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.mocked(getSessionUser).mockResolvedValue({ id: "me", email: "me@example.com" } as never);
});

describe.each([
  ["payments", payments.GET],
  ["recurring", recurring.GET],
])("GET /api/%s by team", (_name, GET) => {
  it.each(["team_id=theirs", "filter=theirs"])("refuses %s to someone outside the team", async (query) => {
    const { reads } = fakeDb();
    expect((await GET(get(query))).status).toBe(403);
    expect(reads).toEqual([]);
  });

  it.each(["team_id=joined", "filter=joined"])("answers %s for a member", async (query) => {
    const { reads } = fakeDb();
    expect((await GET(get(query))).status).toBe(200);
    expect(reads[0].filters).toEqual([["eq", "team_id", "joined"]]);
  });

  it.each(["team_id=mine", "filter=all"])("fails on %s when the memberships cannot be read, instead of a short list", async (query) => {
    const { reads } = fakeDb(true);
    expect((await GET(get(query))).status).toBe(500);
    expect(reads).toEqual([]);
  });

  it("keeps the personal and the all lists as they were", async () => {
    const { reads } = fakeDb();
    await GET(get("filter=personal"));
    await GET(get("filter=all"));
    expect(reads.map((r) => r.filters)).toEqual([
      [["eq", "user_id", "me"], ["is", "team_id", null]],
      [["or", "user_id.eq.me,team_id.in.(mine,joined)"]],
    ]);
  });
});

describe.each([
  ["payments", payments.POST],
  ["recurring", recurring.POST],
  ["assets", assets.POST],
])("POST /api/%s into a team", (_name, POST) => {
  const attempt = async (body: unknown, broken = false) => {
    const { inserts } = fakeDb(broken);
    const { status } = await POST(post(body));
    return { status, inserts: inserts.map((row) => [row.user_id, row.team_id]) };
  };

  it("refuses a team the user is not in", async () => {
    expect(await attempt({ team_id: "theirs" })).toEqual({ status: 403, inserts: [] });
  });

  it("adds nothing when the memberships cannot be read", async () => {
    expect(await attempt({ team_id: "mine" }, true)).toEqual({ status: 500, inserts: [] });
  });

  it("refuses an outsider adding for a member of the team", async () => {
    expect(await attempt({ team_id: "theirs", target_user_id: "stranger" })).toEqual({ status: 403, inserts: [] });
  });

  it("lets a member add their own, and anyone add without a team", async () => {
    expect(await attempt({ team_id: "joined" })).toEqual({ status: 201, inserts: [["me", "joined"]] });
    expect(await attempt({ team_id: "" })).toEqual({ status: 201, inserts: [["me", null]] });
  });
});

describe("adding for another member", () => {
  const attempt = async (POST: typeof assets.POST, body: unknown) => {
    const { inserts } = fakeDb();
    const { status } = await POST(post(body));
    return { status, inserts: inserts.map((row) => [row.user_id, row.team_id]) };
  };

  it("lets only an owner add an asset for another member", async () => {
    expect(await attempt(assets.POST, { team_id: "mine", target_user_id: "friend" })).toEqual({ status: 201, inserts: [["friend", "mine"]] });
    expect(await attempt(assets.POST, { team_id: "joined", target_user_id: "friend" })).toEqual({ status: 403, inserts: [] });
    expect(await attempt(assets.POST, { target_user_id: "friend" })).toEqual({ status: 400, inserts: [] });
  });

  it("refuses an owner adding an asset for someone outside the team", async () => {
    expect(await attempt(assets.POST, { team_id: "mine", target_user_id: "stranger" })).toEqual({ status: 403, inserts: [] });
  });

  it.each([
    ["payments", payments.POST],
    ["recurring", recurring.POST],
  ])("refuses POST /api/%s for anyone else, from an owner of the team too", async (_name, POST) => {
    expect(await attempt(POST, { team_id: "mine", target_user_id: "friend" })).toEqual({ status: 403, inserts: [] });
    expect(await attempt(POST, { team_id: "mine", target_user_id: "me" })).toEqual({ status: 201, inserts: [["me", "mine"]] });
  });
});

it("fails the asset list when the memberships cannot be read", async () => {
  const { reads } = fakeDb(true);
  expect((await assets.GET(get(""))).status).toBe(500);
  expect(reads).toEqual([]);
});

it("does not log who adds a payment or what it is", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
  fakeDb();
  await payments.POST(post({}));
  expect(log).not.toHaveBeenCalled();
  log.mockRestore();
});

describe.each([
  ["payments", payments.POST],
  ["recurring", recurring.POST],
])("POST /api/%s with a bank", (_name, POST) => {
  it("stores a known one and refuses any other", async () => {
    const { inserts } = fakeDb();
    expect((await POST(post({ bank: "teb" }))).status).toBe(201);
    expect((await POST(post({ bank: "evil" }))).status).toBe(400);
    expect(inserts.map((row) => row.bank)).toEqual(["teb"]);
  });

  it("does not name the column without one", async () => {
    const { inserts } = fakeDb();
    await POST(post({}));
    expect(inserts[0]).not.toHaveProperty("bank");
  });
});
