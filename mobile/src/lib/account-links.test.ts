import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { act, createElement } from "react";

type Button = { label: string; onPress: () => unknown; disabled?: boolean; busy?: boolean };

const ui = vi.hoisted(() => ({
  lang: "en" as "en" | "tr",
  buttons: [] as Button[],
  texts: [] as string[],
  openPrivacy: () => undefined as unknown,
  type: (_: string) => undefined as void,
  os: "android",
  dismissed: () => undefined as void,
  sheet: { visible: false, locked: false },
  del: vi.fn(),
  signOut: vi.fn(),
  browser: vi.fn(async () => undefined),
}));

vi.mock("react-native", async () => {
  const { Fragment, createElement: h } = await import("react");
  return {
    Platform: { get OS() { return ui.os; } },
    Pressable: ({ onPress }: { onPress: () => unknown }) => {
      ui.openPrivacy = onPress;
      return null;
    },
    Text: ({ children }: { children?: unknown }) => {
      ui.texts.push(String(children));
      return null;
    },
    View: ({ children }: { children?: unknown }) => h(Fragment, null, children as never),
  };
});
vi.mock("expo-web-browser", () => ({ openBrowserAsync: ui.browser }));
vi.mock("@ptracker/shared/i18n", async (load) => {
  const actual = await load<typeof import("@ptracker/shared/i18n")>();
  return { ...actual, useLang: () => ({ lang: ui.lang, t: actual.translationsFor(ui.lang) }) };
});
vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({ deleteAccount: ui.del, signOut: ui.signOut }) }));
vi.mock("@/lib/config", () => ({ getApiUrl: () => "https://api.test" }));
vi.mock("@/components/ui/bottom-sheet", async () => {
  const { Fragment, createElement: h } = await import("react");
  return {
    BottomSheet: ({ children, visible, locked, onDismissed }: { children?: unknown; visible: boolean; locked: boolean; onDismissed: () => void }) => {
      ui.dismissed = onDismissed;
      ui.sheet = { visible, locked };
      return visible ? h(Fragment, null, children as never) : null;
    },
  };
});
const record = vi.hoisted(() => (props: Button) => (ui.buttons.push(props), null));
vi.mock("@/components/ui/danger-link", () => ({ DangerLink: record }));
vi.mock("@/components/ui/primary-button", () => ({ PrimaryButton: record }));
vi.mock("@/components/ui/error-banner", () => ({ ErrorBanner: ({ message }: { message: string }) => (ui.texts.push(message), null) }));
vi.mock("@/components/ui/text-field", () => ({
  TextField: ({ onChangeText }: { onChangeText: (v: string) => void }) => {
    ui.type = onChangeText;
    return null;
  },
}));

import { ApiError } from "@/lib/api";
import { AccountLinks } from "@/components/account-links";

interface Root {
  render(node: unknown): void;
  unmount(): void;
}
const { createRoot } = createRequire(import.meta.url)("react-dom/client") as { createRoot: (c: unknown) => Root };
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;

const run = (action: () => unknown) => act(async () => void (await action()));
// The sheet's button is drawn after the link that opens it.
const last = (...labels: string[]) => ui.buttons.findLast((b) => labels.includes(b.label))!;
const confirm = () => last("Delete my account", "Deleting…", "Hesabımı sil");

async function open(word: string) {
  await run(() => confirm().onPress());
  await run(() => ui.type(word));
}

beforeEach(async () => {
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
  ui.lang = "en";
  ui.os = "android";
  ui.buttons = [];
  ui.texts = [];
  ui.del.mockReset().mockResolvedValue(undefined);
  ui.signOut.mockReset().mockResolvedValue(undefined);
  const listeners = { addEventListener: () => undefined, removeEventListener: () => undefined };
  root = createRoot({ nodeType: 1, nodeName: "DIV", tagName: "DIV", ownerDocument: { nodeType: 9, ...listeners }, ...listeners });
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});
const render = () => run(() => root.render(createElement(AccountLinks)));

describe("AccountLinks", () => {
  it("opens the privacy policy in the app's language", async () => {
    ui.lang = "tr";
    await render();
    await run(() => ui.openPrivacy());
    expect(ui.browser).toHaveBeenCalledWith("https://api.test/privacy#tr");
  });

  it("waits for the word", async () => {
    await render();
    await open("DELET");
    expect(confirm().disabled).toBe(true);
    await run(() => ui.type("delete"));
    expect(confirm().disabled).toBe(false);
  });

  it("deletes the account in the app's language, closes the sheet and signs out", async () => {
    ui.lang = "tr";
    await render();
    await open("sil");
    await run(() => confirm().onPress());
    expect(ui.del.mock.calls).toEqual([["tr"]]);
    expect(ui.sheet.visible).toBe(false);
    expect(ui.signOut).toHaveBeenCalledTimes(1);
  });

  it("on an iPhone signs out only once the sheet has left the screen", async () => {
    ui.os = "ios";
    await render();
    await open("DELETE");
    await run(() => confirm().onPress());
    expect(ui.sheet.visible).toBe(false);
    expect(ui.signOut).not.toHaveBeenCalled();
    await run(() => ui.dismissed());
    expect(ui.signOut).toHaveBeenCalledTimes(1);
  });

  it("does not sign out when the sheet is only closed", async () => {
    ui.os = "ios";
    await render();
    await open("DELETE");
    await run(() => last("Cancel").onPress());
    await run(() => ui.dismissed());
    expect(ui.sheet.visible).toBe(false);
    expect(ui.del).not.toHaveBeenCalled();
    expect(ui.signOut).not.toHaveBeenCalled();
  });

  it("asks for the word again each time it is opened", async () => {
    await render();
    await open("DELETE");
    await run(() => last("Cancel").onPress());
    await run(() => confirm().onPress());
    expect(confirm().disabled).toBe(true);
  });

  it("says the account is gone when only the sign-out fails", async () => {
    ui.signOut.mockRejectedValue(new Error("keychain"));
    await render();
    await open("DELETE");
    await run(() => confirm().onPress());
    expect(ui.texts).toContain("Your account is deleted, but signing out failed. Press Sign out.");
  });

  it("locks the sheet and the button while it runs", async () => {
    let finish = () => undefined as void;
    ui.del.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    await render();
    await open("DELETE");
    await act(async () => void confirm().onPress());
    expect(ui.sheet.locked).toBe(true);
    expect(confirm().busy).toBe(true);
    expect(last("Cancel").disabled).toBe(true);
    expect(ui.signOut).not.toHaveBeenCalled();
    await run(finish);
    expect(ui.signOut).toHaveBeenCalledTimes(1);
  });

  it("stays signed in and shows the error when it fails", async () => {
    ui.del.mockRejectedValue(new Error("Could not delete the account"));
    await render();
    await open("DELETE");
    await run(() => confirm().onPress());
    expect(ui.texts).toContain("Your account could not be deleted. Try again.");
    expect(ui.sheet).toEqual({ visible: true, locked: false });
    expect(ui.signOut).not.toHaveBeenCalled();
  });

  it("forgets a failure once the sheet is closed", async () => {
    ui.del.mockRejectedValue(new Error("boom"));
    await render();
    await open("DELETE");
    await run(() => confirm().onPress());
    ui.texts = [];
    await run(() => last("Cancel").onPress());
    expect(ui.texts).not.toContain("Your account could not be deleted. Try again.");
  });

  it("says the deletion is not certain when the session has ended", async () => {
    ui.del.mockRejectedValue(new ApiError(401, "unauthorized"));
    await render();
    await open("DELETE");
    await run(() => confirm().onPress());
    expect(ui.texts).toContain("Your session has ended, so your account may not be deleted. Sign out, then sign in again to check. If it was already deleted, signing in opens a new, empty account.");
    expect(ui.sheet.visible).toBe(true);
    expect(ui.signOut).not.toHaveBeenCalled();
  });
});
