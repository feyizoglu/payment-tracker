import { afterEach, describe, expect, it, vi } from "vitest";
import { sendJson } from "@/lib/send-json";

const reply = (ok: boolean, json: () => Promise<unknown>) => vi.stubGlobal("fetch", vi.fn(async () => ({ ok, json })));
afterEach(() => vi.unstubAllGlobals());

describe("sendJson", () => {
  it("answers null when the change was stored", async () => {
    reply(true, async () => ({}));
    expect(await sendJson("/x", "PUT", { a: 1 }, "failed")).toBeNull();
    expect(fetch).toHaveBeenCalledWith("/x", { method: "PUT", headers: { "Content-Type": "application/json" }, body: '{"a":1}' });
  });

  it("sends no body for a delete", async () => {
    reply(true, async () => ({}));
    await sendJson("/x", "DELETE", undefined, "failed");
    expect(fetch).toHaveBeenCalledWith("/x", { method: "DELETE" });
  });

  it("answers the server's reason, or the fallback when it gave none", async () => {
    reply(false, async () => ({ error: "Forbidden" }));
    expect(await sendJson("/x", "PUT", {}, "failed")).toBe("Forbidden");
    reply(false, async () => {
      throw new Error("not json");
    });
    expect(await sendJson("/x", "PUT", {}, "failed")).toBe("failed");
  });

  it("answers the fallback when the request never arrived", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
    expect(await sendJson("/x", "PUT", {}, "failed")).toBe("failed");
  });
});
