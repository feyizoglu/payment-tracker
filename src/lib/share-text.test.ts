import { afterEach, describe, expect, it, vi } from "vitest";
import { shareText } from "./share-text";

afterEach(() => vi.unstubAllGlobals());

describe("shareText", () => {
  it("opens the browser's share menu", async () => {
    const share = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { share });
    expect(await shareText("hi")).toBe("shared");
    expect(share).toHaveBeenCalledWith({ text: "hi" });
  });

  it.each(["AbortError", "InvalidStateError"])("copies nothing when the menu is closed or already open (%s)", async (name) => {
    const writeText = vi.fn();
    const share = async () => Promise.reject(new DOMException("no", name));
    vi.stubGlobal("navigator", { share, clipboard: { writeText } });
    expect(await shareText("hi")).toBe("shared");
    expect(writeText).not.toHaveBeenCalled();
  });

  it("copies when there is no share menu or it is refused", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    expect(await shareText("hi")).toBe("copied");
    vi.stubGlobal("navigator", { share: async () => Promise.reject(new Error("refused")), clipboard: { writeText } });
    expect(await shareText("hi")).toBe("copied");
    expect(writeText.mock.calls).toEqual([["hi"], ["hi"]]);
  });

  it("says when neither works", async () => {
    vi.stubGlobal("navigator", {});
    expect(await shareText("hi")).toBe("failed");
  });
});
