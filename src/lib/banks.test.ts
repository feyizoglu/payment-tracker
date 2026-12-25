import { describe, expect, it } from "vitest";
import { BANKS, androidStoreUrl, bankById, bankOptions, iosBankUrl, readBank } from "./banks";

describe("banks", () => {
  it("finds a bank by the id stored with a payment", () => {
    expect(bankById("garanti")?.name).toBe("Garanti BBVA");
    expect(bankById("gone")).toBeUndefined();
    expect(bankById(null)).toBeUndefined();
  });

  it("offers no bank first", () => {
    expect(bankOptions("None")[0]).toEqual({ value: "", label: "None" });
    expect(bankOptions("None")).toHaveLength(BANKS.length + 1);
  });

  it("stores only known banks", () => {
    expect(readBank("teb")).toBe("teb");
    expect(readBank("")).toBeNull();
    expect(readBank(null)).toBeNull();
    expect(readBank(undefined)).toBeUndefined();
    expect(readBank("evil")).toBe(false);
    expect(readBank({ id: "teb" })).toBe(false);
  });

  it("opens the app by its link on an iPhone, or the store page of a bank without one", () => {
    expect(iosBankUrl(bankById("ziraat")!)).toBe("https://www.ziraatbank.com.tr/ziraatmobil");
    expect(iosBankUrl(bankById("isbank")!)).toBe("https://iscep.page.link/app");
    expect(BANKS.filter((bank) => !bank.iosLink).map((bank) => bank.id)).toEqual(["yapikredi"]);
    expect(iosBankUrl(bankById("yapikredi")!)).toBe("https://apps.apple.com/tr/app/id458627086");
  });

  it("knows the store page on Android", () => {
    expect(androidStoreUrl(bankById("qnb")!)).toBe("https://play.google.com/store/apps/details?id=com.finansbank.mobile.cepsube");
  });
});
