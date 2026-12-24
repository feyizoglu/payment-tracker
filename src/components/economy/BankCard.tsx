"use client";

import { Pencil, Plus } from "lucide-react";
import { currencyLabel } from "@/components/economy/labels";
import { card } from "@/components/ui/styles";
import { checkedText } from "@/lib/asset-check";
import { assetTotalIn, canManageAsset, formatAmount, formatPreferred, isGoldType } from "@/lib/economy";
import { useLang } from "@/lib/i18n";
import { fillTemplate } from "@/lib/word-game";
import type { Asset, ExchangeRates, FiatCurrency, Team } from "@/types";

export default function BankCard({
  bankName,
  assets,
  rates,
  preferred,
  meId,
  teams,
  onEdit,
  onAdd,
}: {
  bankName: string;
  assets: Asset[];
  rates: ExchangeRates | null;
  preferred: FiatCurrency;
  meId?: string;
  teams: Team[];
  onEdit: (asset: Asset) => void;
  onAdd: () => void;
}) {
  const { t } = useLang();
  const now = new Date();
  const worth = (items: Asset[]) => {
    const total = rates ? assetTotalIn(items, preferred, rates) : null;
    return total == null ? "—" : formatPreferred(total, preferred, t.numberLocale);
  };
  const head = "border-t border-gray-100 px-4 py-2.5 text-[13px] font-medium text-gray-600 sm:px-5";
  const cell = "border-t border-gray-100 px-4 py-2 sm:px-5";
  return (
    <section className={card}>
      <div className="flex items-center gap-2 px-4 py-1.5 sm:px-5">
        <h2 className="min-w-0 flex-1 truncate font-semibold text-gray-900">{bankName}</h2>
        <span className="font-semibold tabular-nums text-gray-900">{worth(assets)}</span>
        <button
          type="button"
          aria-label={`${bankName}: ${t.addAsset}`}
          onClick={onAdd}
          className="-mr-3 flex h-11 w-11 items-center justify-center rounded-lg text-done transition hover:bg-green-50"
        >
          <Plus className="h-5 w-5" />
        </button>
      </div>
      <table className="w-full table-fixed text-left text-[15px]">
        <thead>
          <tr>
            <th scope="col" className={`${head} sm:w-[34%]`}>{t.assetColumn}</th>
            <th scope="col" className={`${head} hidden sm:table-cell sm:w-[18%]`}>{t.ownerColumn}</th>
            <th scope="col" className={`${head} text-right`}>{t.amountColumn}</th>
            <th scope="col" className={`${head} hidden text-right sm:table-cell`}>{t.valueColumn}</th>
          </tr>
        </thead>
        <tbody>
          {assets.map((asset) => {
            const name = currencyLabel(asset.currency, t);
            const owner = asset.user_id === meId ? t.you : (asset.user?.name ?? asset.user?.email ?? "—");
            const amount = formatAmount(asset.amount, asset.currency, t.numberLocale);
            const checked = checkedText(asset.checked_at, now, t);
            const value = isGoldType(asset.currency) && rates?.goldError ? t.goldError : worth([asset]);
            return (
              <tr key={asset.id}>
                <th scope="row" className={`${cell} font-medium text-gray-900`}>
                  {name}
                  <span className="block text-[13px] font-normal text-gray-600 sm:hidden">{owner}</span>
                  {checked ? <span className="block text-[13px] font-normal text-gray-600">{checked}</span> : null}
                </th>
                <td className={`${cell} hidden truncate text-gray-900 sm:table-cell`}>{owner}</td>
                <td className={`${cell} text-right font-semibold tabular-nums text-gray-900`}>
                  {canManageAsset(asset, meId, teams) ? (
                    <button
                      type="button"
                      aria-label={`${fillTemplate(t.editAssetLabel, { name })}, ${amount}`}
                      onClick={() => onEdit(asset)}
                      className="inline-flex min-h-10 items-center gap-2 transition hover:opacity-70"
                    >
                      <Pencil className="h-4 w-4 shrink-0 text-gray-500" />
                      {amount}
                    </button>
                  ) : (
                    <span className="inline-flex min-h-10 items-center">{amount}</span>
                  )}
                  <span className="block text-[13px] font-normal text-gray-600 sm:hidden">{value}</span>
                </td>
                <td className={`${cell} hidden text-right tabular-nums text-gray-600 sm:table-cell`}>{value}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
