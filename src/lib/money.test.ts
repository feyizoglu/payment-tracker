import { describe, it, expect } from "vitest";
import { amountInput, formatMoney, formatMoneyTotals, parseAmount, parseQuantity } from "./money";

describe("parseAmount", () => {
  it.each([
    ["1500", 1500],
    ["12,5", 12.5],
    ["12.5", 12.5],
    ["1.234,56", 1234.56],
    ["1,234.56", 1234.56],
    ["1.500", 1500],
    ["1,500", 1500],
    ["1.234.567", 1234567],
    ["1.234.567,8", 1234567.8],
    ["4166.67", 4166.67],
    ["0,500", 0.5],
    [",5", 0.5],
    ["12,", 12],
    [" 12 480,00 ", 12480],
  ])("reads %j", (text, value) => {
    expect(parseAmount(text)).toBe(value);
  });

  it.each(["", " ", ",", "abc", "12a", "1.2.3", "1,234,56", "-5"])("refuses %j", (text) => {
    expect(parseAmount(text)).toBeNaN();
  });
});

describe("parseQuantity", () => {
  it.each([
    ["12.345", 12.345],
    ["12,345", 12.345],
    ["1.500", 1.5],
    [",5", 0.5],
    ["20", 20],
    ["1.234,56", 1234.56],
    ["1.234.567", 1234567],
  ])("reads %j", (text, value) => {
    expect(parseQuantity(text)).toBe(value);
  });

  it.each(["", ",", "12a", "-5"])("refuses %j", (text) => {
    expect(parseQuantity(text)).toBeNaN();
  });
});

describe("amountInput", () => {
  it.each([0.345, 1.5, 12.345, 33.333, 12.3456, 1234.567, 1500])("reads back as %d", (amount) => {
    expect(parseAmount(amountInput(amount))).toBe(amount);
  });

  it("leaves every other amount as it is written", () => {
    expect(amountInput(12.5)).toBe("12.5");
    expect(amountInput(33.333)).toBe("33.3330");
  });
});

describe("formatMoney", () => {
  it("always shows two decimals in the reader's locale", () => {
    expect(formatMoney(12480, "TRY", "tr-TR")).toBe("₺12.480,00");
    expect(formatMoney(9.99, "USD", "en-US")).toBe("$9.99");
  });

  it("reads back what it formats", () => {
    expect(parseAmount(formatMoney(4166.67, "TRY", "tr-TR").slice(1))).toBe(4166.67);
  });
});

describe("formatMoneyTotals", () => {
  it("puts lira first and joins the rest", () => {
    expect(formatMoneyTotals({ USD: 10, TRY: 5 }, "tr-TR")).toBe("₺5,00 + $10,00");
  });

  it("is empty when there is nothing to show", () => {
    expect(formatMoneyTotals({}, "tr-TR")).toBe("");
  });
});
