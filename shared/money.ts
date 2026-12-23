import { getCurrencySymbol } from "./payments";
import type { CurrencyTotals } from "./reports";

// Thousands only: "1.500", "1,234,567".
const GROUPED = /^[1-9]\d{0,2}(?:(?:\.\d{3})+|(?:,\d{3})+)$/;
// A whole part, grouped with one separator or not at all, and a fraction after the other one.
const DECIMAL_COMMA = /^(\d*|[1-9]\d{0,2}(?:\.\d{3})+)(?:,(\d*))?$/;
const DECIMAL_DOT = /^(\d*|[1-9]\d{0,2}(?:,\d{3})+)(?:\.(\d*))?$/;

// Money as people type it: "1.234,56", "1,234.56", "12,5" and "1500" all work whatever the app
// language is. A lone separator before exactly three digits groups thousands ("1.500" is 1500),
// because no supported currency has three decimals. Returns NaN for anything else.
export function parseAmount(text: string): number {
  const value = text.replace(/\s/g, "");
  if (GROUPED.test(value)) return Number(value.replace(/[.,]/g, ""));
  const match = DECIMAL_COMMA.exec(value) ?? DECIMAL_DOT.exec(value);
  if (!match || !(match[1] || match[2])) return NaN;
  return Number(`${match[1].replace(/[.,]/g, "") || "0"}.${match[2] || "0"}`);
}

// Gold weights and counts. Unlike money they do have three decimals, so a lone separator is always
// the decimal point: "12,345" is 12.345 grams.
export function parseQuantity(text: string): number {
  const value = text.replace(/\s/g, "");
  return /^\d*[.,]\d+$/.test(value) ? Number(value.replace(",", ".")) : parseAmount(value);
}

// Seeds an amount field. A stored amount with exactly three decimals would read back as thousands
// ("12.345"), so that case gets a trailing zero.
export function amountInput(amount: number): string {
  return String(amount).replace(/^\d+\.\d{3}$/, "$&0");
}

export function formatMoney(amount: number, currency: string, locale: string): string {
  const text = amount.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${getCurrencySymbol(currency)}${text}`;
}

// "₺1.000,00 + $50,00", lira first. Empty when there is nothing to show.
export function formatMoneyTotals(totals: CurrencyTotals, locale: string): string {
  return Object.entries(totals)
    .sort(([a], [b]) => Number(b === "TRY") - Number(a === "TRY"))
    .map(([currency, amount]) => formatMoney(amount, currency, locale))
    .join(" + ");
}
