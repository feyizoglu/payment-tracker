import { readAmount } from "./asset-form";
import type { Translations } from "./i18n";
import { amountInput } from "./money";
import type { Asset } from "./types";

// The "update amounts" screen of the web and mobile apps.

/** The API's 409 message: an asset was deleted, or changed hands, after the list was loaded. */
export const ASSETS_CHANGED_ERROR = "The asset list has changed";

/** What the amount column can hold, numeric(20, 4). */
export const MAX_ASSET_AMOUNT = 1e16;

export interface CheckItem {
  id: string;
  amount?: number;
}

export function ownAssets(assets: Asset[], userId: string | undefined): Asset[] {
  return assets.filter((asset) => asset.user_id === userId);
}

/** `edits` holds the typed text by asset id. An untouched row sends no amount, so it cannot
 * overwrite a change made elsewhere; `invalid` lists the rows whose text is not an amount. */
export function checkItems(assets: Asset[], edits: Record<string, string>): { items: CheckItem[]; invalid: string[] } {
  const items: CheckItem[] = [];
  const invalid: string[] = [];
  for (const { id, amount: stored, currency } of assets) {
    const text = edits[id];
    if (text === undefined || text === amountInput(stored)) {
      items.push({ id });
      continue;
    }
    const amount = readAmount({ amount: text, currency });
    if (amount >= 0 && amount < MAX_ASSET_AMOUNT) items.push({ id, amount });
    else invalid.push(id);
  }
  return { items, invalid };
}

export function checkedText(
  checkedAt: string | null | undefined,
  now: Date,
  t: Pick<Translations, "checkedToday" | "checkedYesterday" | "checkedDaysAgo">
): string | null {
  if (!checkedAt) return null;
  const midnight = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((midnight(now) - midnight(new Date(checkedAt))) / 86_400_000);
  if (days <= 0) return t.checkedToday;
  return days === 1 ? t.checkedYesterday : t.checkedDaysAgo.replace("{n}", String(days));
}
