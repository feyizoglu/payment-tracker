import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/session", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: vi.fn() }));

import { getSessionUser } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase";
import { DELETE, GET, PATCH } from "./route";

// Minimal stub of the fluent chain GET uses:
// .from("users").select(...).eq("id", ...).maybeSingle() → { data, error }
// maybeSingle is what makes the zero-row case `data: null` with no error;
// `single()` would surface it as a PGRST116 error instead.
function makeDb(result: { data?: unknown; error?: unknown }) {
  const calls: { selected?: string; column?: string; value?: unknown } = {};
  const db = {
    _calls: calls,
    from() {
      const builder = {
        select: (cols: string) => {
          calls.selected = cols;
          return builder;
        },
        eq: (column: string, value: unknown) => {
          calls.column = column;
          calls.value = value;
          return builder;
        },
        maybeSingle: () =>
          Promise.resolve({ data: result.data ?? null, error: result.error ?? null }),
      };
      return builder;
    },
  };
  return db;
}

const get = () => new Request("http://localhost/api/users/me");

const profile = {
  id: "u-1",
  email: "a@x.com",
  name: "Ada",
  avatar_url: "https://img/a.png",
  color: "#ff0000",
};

beforeEach(() => {
  vi.mocked(getSessionUser).mockReset();
  vi.mocked(supabaseAdmin).mockReset();
});

describe("GET /api/users/me", () => {
  it("401s without a session, without touching the database", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null as never);

    const res = await GET(get() as never);

    expect(res.status).toBe(401);
    expect(supabaseAdmin).not.toHaveBeenCalled();
  });

  it("returns the caller's profile, looked up by the session's user id", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@x.com" } as never);
    const db = makeDb({ data: profile });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);

    const res = await GET(get() as never);

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual(profile);
    // The JWT carries the id; looking up by it avoids trusting the email as a key.
    expect(db._calls.column).toBe("id");
    expect(db._calls.value).toBe("u-1");
  });

  it("selects the colour too, so the profile matches what PATCH can change", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@x.com" } as never);
    const db = makeDb({ data: profile });
    vi.mocked(supabaseAdmin).mockReturnValue(db as never);

    await GET(get() as never);

    expect(db._calls.selected).toContain("color");
  });

  it("404s when the session is valid but the user row is gone", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@x.com" } as never);
    vi.mocked(supabaseAdmin).mockReturnValue(makeDb({ data: null }) as never);

    const res = await GET(get() as never);

    expect(res.status).toBe(404);
    // The phone signs out on this code, not on any 404.
    await expect(res.json()).resolves.toMatchObject({ code: "account_gone" });
  });

  it("500s with the database message when the lookup fails", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@x.com" } as never);
    vi.mocked(supabaseAdmin).mockReturnValue(
      makeDb({ data: null, error: { message: "connection reset" } }) as never
    );

    const res = await GET(get() as never);

    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toEqual({ error: "connection reset" });
  });
});

describe("PATCH /api/users/me", () => {
  it("updates the caller's row by id, so a mixed-case session email still matches", async () => {
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "Ann@Example.com" } as never);
    const ops: unknown[][] = [];
    const builder = {
      update: (v: unknown) => {
        ops.push(["update", v]);
        return builder;
      },
      eq: (column: string, value: unknown) => {
        ops.push(["eq", column, value]);
        return Promise.resolve({ error: null });
      },
    };
    vi.mocked(supabaseAdmin).mockReturnValue({ from: () => builder } as never);

    const res = await PATCH(
      new Request("http://localhost/api/users/me", { method: "PATCH", body: JSON.stringify({ color: "#f00" }) }) as never
    );

    expect(res.status).toBe(200);
    expect(ops).toEqual([["update", { color: "#f00" }], ["eq", "id", "u-1"]]);
  });
});

describe("DELETE /api/users/me", () => {
  const send = (body?: unknown) =>
    DELETE(
      new Request("http://localhost/api/users/me", {
        method: "DELETE",
        body: body === undefined ? undefined : JSON.stringify(body),
      }) as never
    );
  const rpc = vi.fn();
  const lookup = vi.fn();
  const eq = vi.fn(() => ({ maybeSingle: lookup }));

  beforeEach(() => {
    rpc.mockReset().mockResolvedValue({ data: true, error: null });
    vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@x.com" } as never);
    vi.mocked(supabaseAdmin).mockReturnValue({ rpc, from: () => ({ select: () => ({ eq }) }) } as never);
    lookup.mockReset().mockResolvedValue({ data: null, error: null });
  });

  it("401s without a session, without touching the database", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null as never);
    expect((await send({ lang: "tr" })).status).toBe(401);
    expect(supabaseAdmin).not.toHaveBeenCalled();
  });

  it("deletes the session's own account, whatever id the body carries", async () => {
    const res = await send({ lang: "tr", id: "u-2", p_user: "u-2" });
    expect(res.status).toBe(204);
    expect(rpc.mock.calls).toEqual([["account_delete", { p_user: "u-1", p_label: "Silinen kullanıcı" }]]);
  });

  it.each([[{ lang: "en" }], [{ lang: "__proto__" }], [{ lang: 5 }], [null], [undefined]])("uses the English label for %j", async (body) => {
    await send(body);
    expect(rpc.mock.calls[0][1].p_label).toBe("Deleted user");
  });

  it("counts an account that is already gone as deleted", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    expect((await send({ lang: "en" })).status).toBe(204);
    expect(eq).toHaveBeenCalledWith("email", "a@x.com");
  });

  it("401s when the token is of a deleted account but the person has signed up again", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    lookup.mockResolvedValue({ data: { id: "u-9" }, error: null });
    expect((await send({ lang: "en" })).status).toBe(401);
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("500s when it cannot tell whether the person has signed up again", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    rpc.mockResolvedValue({ data: false, error: null });
    lookup.mockResolvedValue({ data: null, error: { message: "timeout" } });
    expect((await send({ lang: "en" })).status).toBe(500);
    log.mockRestore();
  });

  it("500s without the database's own message", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    rpc.mockResolvedValue({ data: null, error: { message: "deadlock detected" } });
    const res = await send({ lang: "en" });
    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toEqual({ error: "Could not delete the account" });
    log.mockRestore();
  });
});
