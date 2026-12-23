import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRequire } from "node:module";
import { act, createElement } from "react";

const state = vi.hoisted(() => ({
  platform: { OS: "android" as string },
  press: null as null | (() => Promise<void>),
  texts: new Map<string, unknown>(),
  t: { signIn: "SIGN_IN", signInFailed: "SIGN_IN_FAILED", signInNoIdToken: "NO_ID_TOKEN" },
}));

const google = vi.hoisted(() => ({
  configure: vi.fn(),
  hasPlayServices: vi.fn(async () => true),
  signIn: vi.fn(async () => ({ type: "cancelled" }) as { type: string }),
}));

vi.mock("react-native", async () => {
  const { Fragment, createElement: h } = await import("react");
  return {
    Platform: state.platform,
    ActivityIndicator: () => null,
    Pressable: ({ onPress, children }: { onPress: () => Promise<void>; children?: unknown }) => {
      state.press = onPress;
      return h(Fragment, null, children as never);
    },
    Text: ({ className, children }: { className: string; children?: unknown }) => {
      state.texts.set(className, children);
      return null;
    },
    View: ({ children }: { children?: unknown }) => {
      state.texts.clear();
      return h(Fragment, null, children as never);
    },
  };
});
vi.mock("@react-native-google-signin/google-signin", () => ({
  GoogleSignin: google,
  isErrorWithCode: () => false,
  statusCodes: { SIGN_IN_CANCELLED: "SIGN_IN_CANCELLED" },
}));
vi.mock("@ptracker/shared/i18n", () => ({ useLang: () => ({ lang: "en", t: state.t }) }));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({ signInWithGoogleIdToken: vi.fn() }) }));

interface Root {
  render(node: unknown): void;
  unmount(): void;
}
const { createRoot } = createRequire(import.meta.url)("react-dom/client") as {
  createRoot: (container: unknown) => Root;
};

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;

function container() {
  const listeners = { addEventListener: () => undefined, removeEventListener: () => undefined };
  return { nodeType: 1, nodeName: "DIV", tagName: "DIV", ownerDocument: { nodeType: 9, ...listeners }, ...listeners };
}

async function flush() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  });
}

async function renderAndPress(os: string) {
  state.platform.OS = os;
  vi.resetModules();
  const { default: SignIn } = await import("@/app/sign-in");
  root = createRoot(container());
  await act(async () => root?.render(createElement(SignIn)));
  await act(async () => state.press?.());
  await flush();
}

const errorText = () => state.texts.get("text-center text-sm text-red-700");

beforeEach(() => {
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
  vi.clearAllMocks();
  state.press = null;
  state.texts.clear();
  vi.stubEnv("EXPO_PUBLIC_GOOGLE_CLIENT_ID", "web-client");
  vi.stubEnv("EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID", "ios-client");
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("SignIn screen: configuring Google sign-in", () => {
  it("passes the iOS client id along with the web client id on iOS", async () => {
    await renderAndPress("ios");
    expect(google.configure).toHaveBeenCalledTimes(1);
    expect(google.configure.mock.calls[0][0]).toStrictEqual({ webClientId: "web-client", iosClientId: "ios-client" });
    expect(google.signIn).toHaveBeenCalledTimes(1);
  });

  it("passes only the web client id on Android", async () => {
    await renderAndPress("android");
    expect(google.configure).toHaveBeenCalledTimes(1);
    expect(google.configure.mock.calls[0][0]).toStrictEqual({ webClientId: "web-client" });
    expect(google.signIn).toHaveBeenCalledTimes(1);
  });

  it("shows the missing iOS client id as an error and does not open the sign-in", async () => {
    vi.stubEnv("EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID", "");
    await renderAndPress("ios");
    expect(errorText()).toBe("EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID is not set");
    expect(google.configure).not.toHaveBeenCalled();
    expect(google.signIn).not.toHaveBeenCalled();
  });
});
