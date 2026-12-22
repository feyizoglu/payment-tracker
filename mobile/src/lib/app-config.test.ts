import { createRequire } from "node:module";
import { afterEach, describe, expect, it, vi } from "vitest";

const require = createRequire(import.meta.url);
const appConfig = require("../../app.config.js") as (arg: { config: unknown }) => { plugins: unknown[] };
const { expo } = require("../../app.json");

const PLUGIN = "@react-native-google-signin/google-signin";
const googlePlugin = () =>
  appConfig({ config: expo }).plugins.find((p) => (Array.isArray(p) ? p[0] : p) === PLUGIN);

afterEach(() => vi.unstubAllEnvs());

describe("app config", () => {
  it("gives Google sign-in the reversed iOS client id as its URL scheme", () => {
    vi.stubEnv("EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID", "123-abc.apps.googleusercontent.com");
    expect(googlePlugin()).toEqual([PLUGIN, { iosUrlScheme: "com.googleusercontent.apps.123-abc" }]);
  });

  it("needs the iOS client id only for an iOS build", () => {
    vi.stubEnv("EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID", "");
    vi.stubEnv("EAS_BUILD_PLATFORM", "android");
    expect(googlePlugin()).toBe(PLUGIN);
    vi.stubEnv("EAS_BUILD_PLATFORM", "ios");
    expect(() => googlePlugin()).toThrow("EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID");
  });
});
