import { describe, it, expect } from "vitest";
import type { Asset } from "@ptracker/shared/types";
import {
  emptyAssetForm,
  assetEditState,
  validateAssetForm,
  validateAssetEdit,
  assetFormToBody,
  assetEditToBody,
  amountUnitHint,
} from "@/lib/asset-form";

const messages = { fillRequired: "fill-required", amountPositive: "amount-positive", amountZeroOrMore: "zero-or-more" };

const valid = emptyAssetForm({ bankName: "Garanti", amount: "1500" });

const asset: Asset = {
  id: "a1",
  user_id: "u1",
  team_id: null,
  bank_name: "Akbank",
  currency: "GRAM_ALTIN",
  amount: 12.5,
  created_at: "",
};

describe("validateAssetForm", () => {
  it("accepts a complete form", () => {
    expect(validateAssetForm(valid, messages)).toBeNull();
  });

  it("requires a bank name", () => {
    expect(validateAssetForm({ ...valid, bankName: "  " }, messages)).toBe("fill-required");
  });

  it("requires a positive amount", () => {
    expect(validateAssetForm({ ...valid, amount: "0" }, messages)).toBe("amount-positive");
    expect(validateAssetForm({ ...valid, amount: "-3" }, messages)).toBe("amount-positive");
    expect(validateAssetForm({ ...valid, amount: "" }, messages)).toBe("amount-positive");
    expect(validateAssetForm({ ...valid, amount: "abc" }, messages)).toBe("amount-positive");
    expect(validateAssetForm({ ...valid, amount: "12abc" }, messages)).toBe("amount-positive");
  });

  it("accepts a fractional gold amount", () => {
    expect(validateAssetForm({ ...valid, currency: "GRAM_ALTIN", amount: "0.5" }, messages)).toBeNull();
  });
});

describe("assetFormToBody", () => {
  it.each([
    ["12.480,50", 12480.5],
    ["12,480.50", 12480.5],
    ["12.480", 12480],
    ["12,5", 12.5],
  ] as const)("reads a typed money amount %j", (amount, value) => {
    expect(validateAssetForm({ ...valid, amount }, messages)).toBeNull();
    expect(assetFormToBody({ ...valid, amount }).amount).toBe(value);
  });

  it("reads three decimals of gold as a fraction, not as thousands", () => {
    expect(assetFormToBody({ ...valid, currency: "GRAM_ALTIN", amount: "12,345" }).amount).toBe(12.345);
  });

  it("groups thousands in a count of coins, and still takes a fraction", () => {
    const pieces = (amount: string) => assetFormToBody({ ...valid, currency: "CEYREK_ALTIN", amount }).amount;
    expect([pieces("1.500"), pieces("1,500"), pieces("1,5"), pieces("3")]).toEqual([1500, 1500, 1.5, 3]);
  });

  it("sends a personal asset with a null team", () => {
    expect(assetFormToBody(valid)).toEqual({
      bank_name: "Garanti",
      currency: "USD",
      amount: 1500,
      team_id: null,
      target_user_id: undefined,
    });
  });

  it("trims the bank name and coerces the amount", () => {
    const body = assetFormToBody({ ...valid, bankName: "  Akbank  ", amount: "12.5" });
    expect(body.bank_name).toBe("Akbank");
    expect(body.amount).toBe(12.5);
  });

  it("drops target_user_id without a team", () => {
    const body = assetFormToBody({ ...valid, teamId: "", targetUserId: "u2" });
    expect(body.team_id).toBeNull();
    expect(body.target_user_id).toBeUndefined();
  });

  it("keeps target_user_id alongside a team", () => {
    const body = assetFormToBody({ ...valid, teamId: "t1", targetUserId: "u2" });
    expect(body.team_id).toBe("t1");
    expect(body.target_user_id).toBe("u2");
  });

  it("carries the gold type through as the currency", () => {
    expect(assetFormToBody({ ...valid, currency: "CEYREK_ALTIN", amount: "3" }).currency).toBe("CEYREK_ALTIN");
  });
});

describe("edit", () => {
  it("seeds from the asset", () => {
    expect(assetEditState(asset)).toEqual({ bankName: "Akbank", amount: "12.5", currency: "GRAM_ALTIN" });
  });

  it("needs a bank name and accepts 0, an emptied account", () => {
    expect(validateAssetEdit({ bankName: "Akbank", amount: "1", currency: "USD" }, messages)).toBeNull();
    expect(validateAssetEdit({ bankName: "", amount: "1", currency: "USD" }, messages)).toBe("fill-required");
    expect(validateAssetEdit({ bankName: "Akbank", amount: "0", currency: "USD" }, messages)).toBeNull();
  });

  it("rejects an edited amount with trailing garbage", () => {
    expect(validateAssetEdit({ bankName: "Akbank", amount: "12abc", currency: "USD" }, messages)).toBe("zero-or-more");
  });

  it("reads typed amounts by the asset's own currency", () => {
    expect(assetEditToBody({ bankName: "Akbank", amount: "12.480,50", currency: "TRY" }).amount).toBe(12480.5);
    expect(assetEditToBody({ bankName: "Akbank", amount: "12.345", currency: "GRAM_ALTIN" }).amount).toBe(12.345);
  });

  it.each(["USD", "GRAM_ALTIN", "CEYREK_ALTIN"] as const)("saves an untouched %s amount unchanged", (currency) => {
    for (const amount of [0.345, 1.5, 12.345, 12.3456, 1234.567, 1500]) {
      expect(assetEditToBody(assetEditState({ ...asset, currency, amount })).amount).toBe(amount);
    }
  });

  it("never sends currency or team — re-denominating would rewrite the value", () => {
    const body = assetEditToBody({ bankName: "Akbank", amount: "20", currency: "USD" });
    expect(body).toEqual({ bank_name: "Akbank", amount: 20 });
    expect(body).not.toHaveProperty("currency");
    expect(body).not.toHaveProperty("team_id");
  });
});

describe("amountUnitHint", () => {
  it("says grams for weighed gold and pieces for coins", () => {
    expect(amountUnitHint("BILEZIK", "gr", "adet")).toBe("gr");
    expect(amountUnitHint("GRAM_ALTIN", "gr", "adet")).toBe("gr");
    expect(amountUnitHint("CEYREK_ALTIN", "gr", "adet")).toBe("adet");
    expect(amountUnitHint("TAM_ALTIN", "gr", "adet")).toBe("adet");
  });

  it("stays silent for fiat, where the symbol already says it", () => {
    expect(amountUnitHint("USD", "gr", "adet")).toBeUndefined();
    expect(amountUnitHint("TRY", "gr", "adet")).toBeUndefined();
  });
});
