import { describe, it, expect, vi, beforeEach } from "vitest";

type Callbacks = {
  signIn(args: { user: { email?: string | null; name?: string | null; image?: string | null } }): Promise<boolean>;
  jwt(args: { token: Record<string, unknown> }): Promise<Record<string, unknown> | null>;
  session(args: { session: { user?: { email?: string | null } }; token: Record<string, unknown> }): Promise<{ user?: { email?: string | null; id?: string } }>;
};

const captured = vi.hoisted(() => ({ callbacks: null as unknown, ops: [] as unknown[][], lookup: {} as unknown }));

vi.mock("next-auth", () => ({
  default: (config: { callbacks: unknown }) => {
    captured.callbacks = config.callbacks;
    return { handlers: {}, signIn: vi.fn(), signOut: vi.fn(), auth: vi.fn() };
  },
}));
vi.mock("next-auth/providers/google", () => ({ default: () => ({}) }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => {
    const builder = {
      upsert: (payload: unknown, opts: unknown) => {
        captured.ops.push(["upsert", payload, opts]);
        return builder;
      },
      select: () => builder,
      eq: (column: string, value: unknown) => {
        captured.ops.push(["eq", column, value]);
        return builder;
      },
      single: () => Promise.resolve({ data: { id: "u1" }, error: null }),
      maybeSingle: () => Promise.resolve(captured.lookup),
    };
    return { from: () => builder };
  },
}));

import "./auth";

const callbacks = () => captured.callbacks as Callbacks;

beforeEach(() => {
  captured.ops.length = 0;
  captured.lookup = { data: { id: "u1" }, error: null };
  vi.spyOn(console, "log").mockImplementation(() => undefined);
});

describe("NextAuth callbacks", () => {
  it("upserts the user with a lowercased email", async () => {
    await callbacks().signIn({ user: { email: "Ann@Example.com", name: "Ann", image: null } });
    expect(captured.ops).toEqual([
      ["upsert", { email: "ann@example.com", name: "Ann", avatar_url: null }, { onConflict: "email" }],
    ]);
  });

  it("looks the session user up by the lowercased email", async () => {
    const token = await callbacks().jwt({ token: { email: "Ann@Example.com" } });
    expect(captured.ops).toEqual([["eq", "email", "ann@example.com"]]);
    const session = await callbacks().session({ session: { user: { email: "Ann@Example.com" } }, token: token! });
    expect(session.user?.id).toBe("u1");
  });

  it("keeps the session of the same account", async () => {
    expect(await callbacks().jwt({ token: { email: "ann@example.com", userId: "u1" } })).toEqual({ email: "ann@example.com", userId: "u1" });
  });

  it("ends the session when the account is deleted", async () => {
    captured.lookup = { data: null, error: null };
    expect(await callbacks().jwt({ token: { email: "ann@example.com", userId: "u1" } })).toBeNull();
  });

  it("ends an old session when the same Google account has signed up again", async () => {
    expect(await callbacks().jwt({ token: { email: "ann@example.com", userId: "u0" } })).toBeNull();
  });

  it("keeps the session and its id when the lookup fails, so an outage does not look like a sign-out", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    captured.lookup = { data: null, error: { message: "timeout" } };
    const token = await callbacks().jwt({ token: { email: "ann@example.com", userId: "u1" } });
    expect(token).toMatchObject({ email: "ann@example.com" });
    const session = await callbacks().session({ session: { user: { email: "ann@example.com" } }, token: token! });
    expect(session.user?.id).toBe("u1");
    log.mockRestore();
  });
});
