import { createRequire } from "node:module";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BANKS } from "@ptracker/shared/banks";

const require = createRequire(import.meta.url);
const appConfig = require("../../app.config.js") as (arg: { config: unknown }) => { plugins: unknown[] };
const { expo } = require("../../app.json");

const PLUGIN = "@react-native-google-signin/google-signin";
const googlePlugin = () =>
  appConfig({ config: expo }).plugins.find((p) => (Array.isArray(p) ? p[0] : p) === PLUGIN);

type Entry = { $: { "android:name": string } };
interface Mod {
  modRequest: object;
  modResults: { manifest: { queries?: { package?: Entry[]; intent?: object[] }[] } };
}
type Plugin = (config: object) => { mods: { android: { manifest: (mod: Mod) => Promise<Mod> } } };

async function queriesAfterPlugins(manifest: Mod["modResults"]["manifest"]) {
  const own = appConfig({ config: expo }).plugins.filter((p): p is Plugin => typeof p === "function");
  const config = own.reduce<object>((current, plugin) => plugin(current), {}) as ReturnType<Plugin>;
  const { modResults } = await config.mods.android.manifest({ modRequest: {}, modResults: { manifest } });
  return modResults.manifest.queries;
}
const named = (name: string): Entry => ({ $: { "android:name": name } });
const bankApps = BANKS.map((bank) => bank.android).sort().map(named);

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

  it("lets Android show every bank's app beside what the manifest already asked for", async () => {
    const intent = [{ action: [named("android.intent.action.VIEW")] }];
    const other = { package: [named("com.example.other")] };
    expect(await queriesAfterPlugins({ queries: [{ intent, package: [named("com.example.kept")] }, other] })).toEqual([
      { intent, package: [named("com.example.kept"), ...bankApps] },
      other,
    ]);
  });

  it("lists the banks' apps in a manifest that asked for none", async () => {
    expect(await queriesAfterPlugins({})).toEqual([{ package: bankApps }]);
  });
});
