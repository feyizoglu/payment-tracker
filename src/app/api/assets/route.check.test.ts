import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: vi.fn() }));

import { getSessionUser } from "@/lib/session";
import { open } from "@/lib/sealed";
import { supabaseAdmin } from "@/lib/supabase";
import { PATCH } from "./route";

const [A, B] = [1, 2].map((n) => `0000000a-0000-4000-8000-00000000000${n}`);
const rpc = vi.fn();
const patch = (body: unknown) =>
  PATCH(new Request("http://localhost/api/assets", { method: "PATCH", body: typeof body === "string" ? body : JSON.stringify(body) }) as never);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@x" });
  vi.mocked(supabaseAdmin).mockReturnValue({ rpc } as never);
  rpc.mockResolvedValue({ error: null });
});

describe("PATCH /api/assets", () => {
  it("401s without a session", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    expect((await patch({ items: [{ id: A }] })).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("saves for the signed-in person only, and passes nothing but ids and amounts", async () => {
    const res = await patch({ user_id: "u-2", items: [{ id: A, amount: 0, user_id: "u-2" }, { id: B }] });
    expect(res.status).toBe(204);
    const [[name, args]] = rpc.mock.calls;
    expect([name, args.p_user]).toEqual(["assets_check_sealed", "u-1"]);
    expect(args.p_items).toEqual([{ id: A, amount_enc: expect.stringMatching(/^v1\./) }, { id: B, amount_enc: undefined }]);
    expect(open(args.p_items[0])).toEqual({ id: A, amount: 0 });
  });

  it.each([
    ["not JSON", "{"],
    ["no items", {}],
    ["an empty list", { items: [] }],
    ["too many items", { items: Array.from({ length: 501 }, (_, n) => ({ id: A.slice(0, -4) + String(n).padStart(4, "0") })) }],
    ["a null item", { items: [null] }],
    ["a bad id", { items: [{ id: "x" }] }],
    ["the same asset twice", { items: [{ id: A }, { id: A }] }],
    ["the same asset in capitals", { items: [{ id: A }, { id: A.toUpperCase() }] }],
    ["a negative amount", { items: [{ id: A, amount: -1 }] }],
    ["an amount as text", { items: [{ id: A, amount: "5" }] }],
    ["a null amount", { items: [{ id: A, amount: null }] }],
    ["an amount the column cannot hold", { items: [{ id: A, amount: 1e16 }] }],
  ])("400s on %s", async (_name, body) => {
    expect((await patch(body)).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("409s when an asset is gone or not theirs", async () => {
    rpc.mockResolvedValue({ error: { code: "P0404", message: "asset not found" } });
    const res = await patch({ items: [{ id: A }] });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "The asset list has changed" });
  });

  it("500s with a general text on any other error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    rpc.mockResolvedValue({ error: { code: "XX000", message: "secret detail" } });
    const res = await patch({ items: [{ id: A }] });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Internal error" });
  });
});
