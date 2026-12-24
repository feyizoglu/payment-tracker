import { describe, expect, it } from "vitest";
import { checkItems, checkedText, ownAssets } from "@/lib/asset-check";
import { translationsFor } from "@/lib/i18n";
import type { Asset } from "@/types";

const asset = (over: Partial<Asset>): Asset => ({
  id: "a-1", user_id: "u-1", team_id: null, bank_name: "Bank", currency: "TRY", amount: 100, created_at: "", ...over,
});

describe("ownAssets", () => {
  it("keeps my assets, also those in a team, and drops everybody else's", () => {
    const mine = [asset({}), asset({ id: "a-2", team_id: "t-1" })];
    expect(ownAssets([...mine, asset({ id: "a-3", user_id: "u-2" })], "u-1")).toEqual(mine);
    expect(ownAssets(mine, undefined)).toEqual([]);
  });
});

describe("checkItems", () => {
  const cash = asset({});
  const gold = asset({ id: "a-2", currency: "GRAM_ALTIN", amount: 12.345 });

  it("sends an amount only for a row whose text was changed", () => {
    expect(checkItems([cash, gold], {})).toEqual({ items: [{ id: "a-1" }, { id: "a-2" }], invalid: [] });
    expect(checkItems([cash, gold], { "a-1": "1.250,50", "a-2": "12.3450" })).toEqual({
      items: [{ id: "a-1", amount: 1250.5 }, { id: "a-2" }],
      invalid: [],
    });
  });

  it("reads grams with a decimal comma and money with a thousands dot", () => {
    expect(checkItems([cash, gold], { "a-1": "1.500", "a-2": "1,500" }).items).toEqual([
      { id: "a-1", amount: 1500 },
      { id: "a-2", amount: 1.5 },
    ]);
  });

  it("allows 0, an emptied account", () => {
    expect(checkItems([cash], { "a-1": "0" })).toEqual({ items: [{ id: "a-1", amount: 0 }], invalid: [] });
  });

  it("names the rows it cannot read", () => {
    expect(checkItems([cash, gold], { "a-1": " ", "a-2": "abc" }).invalid).toEqual(["a-1", "a-2"]);
    expect(checkItems([cash], { "a-1": "-5" }).invalid).toEqual(["a-1"]);
    expect(checkItems([cash], { "a-1": "99999999999999999" }).invalid).toEqual(["a-1"]);
  });

  it("ignores text typed for an asset that is gone", () => {
    expect(checkItems([cash], { "a-9": "x" })).toEqual({ items: [{ id: "a-1" }], invalid: [] });
  });
});

describe("checkedText", () => {
  const now = new Date(2026, 11, 24, 0, 30);
  const text = (day: Date, lang: "tr" | "en" = "tr") => checkedText(day.toISOString(), now, translationsFor(lang));

  it("counts calendar days, not 24 hours", () => {
    expect(text(new Date(2026, 11, 24, 0, 5))).toBe("Bugün güncellendi");
    expect(text(new Date(2026, 11, 23, 23, 50))).toBe("Dün güncellendi");
    expect(text(new Date(2026, 11, 1, 12))).toBe("23 gün önce güncellendi");
    expect(text(new Date(2026, 11, 1, 12), "en")).toBe("Updated 23 days ago");
  });

  it("says today for a clock that runs behind the server", () => {
    expect(text(new Date(2026, 11, 25, 0, 1))).toBe("Bugün güncellendi");
  });

  it("says nothing when the date is unknown", () => {
    expect(checkedText(null, now, translationsFor("tr"))).toBeNull();
    expect(checkedText(undefined, now, translationsFor("tr"))).toBeNull();
  });
});
