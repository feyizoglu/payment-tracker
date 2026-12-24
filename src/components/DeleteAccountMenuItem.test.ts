import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";

const signOut = vi.hoisted(() => vi.fn());
vi.mock("react/jsx-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("react/jsx-dev-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("lucide-react", async (load) => (await import("@/test-utils/host")).noIcons(await load()));
vi.mock("@/lib/focus-trap", () => ({ useFocusTrap: () => ({ ref: null, before: () => undefined, after: () => undefined }) }));
vi.mock("@/lib/web-push-client", () => ({ signOutWithPushCleanup: signOut }));

import DeleteAccountMenuItem from "@/components/DeleteAccountMenuItem";
import { LanguageProvider, type Lang } from "@/lib/i18n";
import { button, click, mount, nodes, Refused, run, sent, shows, stubFetch, submit, type, unmount } from "@/test-utils/host";

const FAILED = "Your account could not be deleted. Try again.";
const typeWord = (word: string) => type({ name: "confirm" }, word);
// Like submit(), without waiting for the request to end.
const press = () => run(() => void (nodes("form")[0].props.onSubmit as (e: unknown) => unknown)({ preventDefault: () => undefined }));
const submitButton = () => nodes("button").find((n) => n.props.type === "submit")!;

async function openDialog(lang: Lang = "en") {
  await mount(createElement(LanguageProvider, { initialLang: lang }, createElement(DeleteAccountMenuItem)));
  await click(lang === "en" ? "Delete my account" : "Hesabımı sil");
}

beforeEach(() => {
  signOut.mockReset().mockResolvedValue(undefined);
});
afterEach(unmount);

describe("DeleteAccountMenuItem", () => {
  it("sends nothing until the word is typed, not even with Enter", async () => {
    await openDialog();
    const fetch = stubFetch(() => null);
    expect(submitButton().props.disabled).toBe(true);
    await typeWord("DELET");
    await submit();
    expect(submitButton().props.disabled).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("deletes the account in the user's language, then signs out", async () => {
    await openDialog("tr");
    const fetch = stubFetch(() => {
      expect(signOut).not.toHaveBeenCalled();
      return null;
    });
    await typeWord("sil");
    await submit();
    expect(sent(fetch)).toEqual({ url: "/api/users/me", method: "DELETE", body: { lang: "tr" } });
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it("keeps the dialog open and the session alive when it fails, and can try again", async () => {
    await openDialog();
    stubFetch(() => new Refused({ error: "Could not delete the account" }));
    await typeWord("DELETE");
    await submit();
    expect(shows(FAILED)).toBe(true);
    expect(signOut).not.toHaveBeenCalled();
    expect(submitButton().props.disabled).toBe(false);
  });

  it("signs out when there is no session left: the account went before, but its answer was lost", async () => {
    await openDialog();
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 401, json: async () => ({ error: "Unauthorized" }) })));
    await typeWord("DELETE");
    await submit();
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(shows(FAILED)).toBe(false);
  });

  it("does not say the account is deleted when it only knows the session is gone", async () => {
    signOut.mockRejectedValue(new Error("Sign-out failed"));
    await openDialog();
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 401 })));
    await typeWord("DELETE");
    await submit();
    expect(shows(FAILED)).toBe(true);
  });

  it("shows the error when the network is down", async () => {
    await openDialog();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await typeWord("DELETE");
    await submit();
    expect(shows(FAILED)).toBe(true);
    expect(signOut).not.toHaveBeenCalled();
  });

  it("closes with Cancel and sends nothing", async () => {
    await openDialog();
    const fetch = stubFetch(() => null);
    await typeWord("DELETE");
    await click("Cancel");
    expect(nodes("form")).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends one request however often it is pressed, and cannot be closed meanwhile", async () => {
    await openDialog();
    let finish: (reply: unknown) => void = () => undefined;
    const fetch = stubFetch(() => new Promise((resolve) => (finish = resolve)));
    await typeWord("DELETE");
    await press();
    await press();
    await click("Close");
    expect(button("Cancel").props.disabled).toBe(true);
    expect(submitButton().props.disabled).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
    await run(() => finish(null));
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it("says the account is gone when only the sign-out fails", async () => {
    signOut.mockRejectedValue(new Error("Sign-out failed"));
    await openDialog();
    stubFetch(() => null);
    await typeWord("DELETE");
    await submit();
    expect(shows(FAILED)).toBe(false);
    expect(shows("Your account is deleted, but signing out failed. Press Sign out.")).toBe(true);
    expect(submitButton().props.disabled).toBe(true);
  });
});
