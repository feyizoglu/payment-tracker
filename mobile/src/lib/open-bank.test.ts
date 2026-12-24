import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const state = vi.hoisted(() => ({ os: "android", launcher: null as null | { openApplication: (name: string) => void }, openURL: vi.fn(async (_url: string) => undefined) }));
vi.mock("react-native", () => ({ Platform: { get OS() { return state.os; } }, Linking: { openURL: state.openURL } }));
vi.mock("expo", () => ({ requireOptionalNativeModule: () => state.launcher }));

import { BANKS, bankById } from "@ptracker/shared/banks";
import { openBank } from "./open-bank";

const garanti = bankById("garanti")!;
const STORE = "https://play.google.com/store/apps/details?id=com.garanti.cepsubesi";

beforeEach(() => {
  state.os = "android";
  state.launcher = null;
  state.openURL.mockClear();
});

describe("openBank", () => {
  it("opens the app on Android", async () => {
    const openApplication = vi.fn();
    state.launcher = { openApplication };
    await openBank(garanti);
    expect(openApplication).toHaveBeenCalledWith("com.garanti.cepsubesi");
    expect(state.openURL).not.toHaveBeenCalled();
  });

  it("opens the store page when the app is missing or this build cannot open apps", async () => {
    await openBank(garanti);
    state.launcher = {
      openApplication: () => {
        throw new Error("not found");
      },
    };
    await openBank(garanti);
    expect(state.openURL.mock.calls).toEqual([[STORE], [STORE]]);
  });

  it("opens the bank's own link on an iPhone", async () => {
    state.os = "ios";
    await openBank(garanti);
    expect(state.openURL).toHaveBeenCalledWith("https://www.garantibbva.com.tr/cs/");
  });

  it("may see every bank's app on Android", () => {
    const config = readFileSync(path.resolve(__dirname, "../../app.config.js"), "utf8");
    for (const bank of BANKS) expect(config).toContain(`"${bank.android}"`);
  });
});
