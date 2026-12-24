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

  it("copies nothing when the person closes the menu", async () => {
    const writeText = vi.fn();
    const share = async () => Promise.reject(new DOMException("closed", "AbortError"));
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
    expect(writeText).toHaveBeenCalledTimes(2);
  });

  it("says when neither works", async () => {
    vi.stubGlobal("navigator", {});
    expect(await shareText("hi")).toBe("failed");
  });
});
