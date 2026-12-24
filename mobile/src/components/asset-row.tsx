import { checkedText } from "@ptracker/shared/asset-check";
import {
  GOLD_TYPES,
  formatAmount,
  formatPreferred,
  fromUSD,
  hashColor,
  isGoldType,
  toUSD,
} from "@ptracker/shared/economy";
import type { Asset, Currency, ExchangeRates, FiatCurrency } from "@ptracker/shared/types";
import { useLang, type Translations } from "@ptracker/shared/i18n";
import { Pressable, Text, View } from "react-native";

const FIAT_NAMES = { TRY: "currencyTRY", USD: "currencyUSD", EUR: "currencyEUR", GBP: "currencyGBP" } as const;

export function currencyName(currency: Currency, t: Translations): string {
  const gold = GOLD_TYPES.find((g) => g.value === currency);
  return gold ? t[gold.labelKey] : t[FIAT_NAMES[currency as FiatCurrency]];
}

export function AssetRow({
  asset,
  rates,
  preferredCurrency,
  mine,
  onEdit,
}: {
  asset: Asset;
  rates: ExchangeRates | null;
  preferredCurrency: FiatCurrency;
  mine: boolean;
  onEdit?: (asset: Asset) => void; // absent when the asset is someone else's to manage
}) {
  const { t } = useLang();
  const goldUnpriced = isGoldType(asset.currency) && !!rates?.goldError;

  // The converted line is redundant when the asset is already in the display currency,
  // and impossible when the gold price is missing.
  const converted =
    rates && !goldUnpriced && asset.currency !== preferredCurrency
      ? formatPreferred(fromUSD(toUSD(asset.amount, asset.currency, rates), preferredCurrency, rates), preferredCurrency, t.numberLocale)
      : null;

  const checked = checkedText(asset.checked_at, new Date(), t);
  const ownerName = asset.user?.name || asset.user?.email || "";
  const row = (
    <>
      <View
        className="h-7 w-7 items-center justify-center rounded-full"
        style={{ backgroundColor: asset.user?.color ?? hashColor(asset.user_id) }}>
        <Text className="text-[13px] font-bold text-white">{(ownerName || "?").charAt(0).toUpperCase()}</Text>
      </View>
      <View className="flex-1 gap-0.5">
        <Text className="text-[15px] font-medium text-gray-900" numberOfLines={1}>
          {currencyName(asset.currency, t)}
        </Text>
        <Text className="text-[13px] text-gray-600" numberOfLines={1}>
          {mine ? t.you : ownerName}
        </Text>
        {checked ? <Text className="text-[13px] text-gray-600">{checked}</Text> : null}
      </View>
      <View className="items-end gap-0.5">
        <Text className="text-[15px] font-semibold text-gray-900">
          {formatAmount(asset.amount, asset.currency, t.numberLocale)}
        </Text>
        {goldUnpriced ? (
          <Text className="text-[13px] text-amber-800">{t.goldError}</Text>
        ) : converted ? (
          <Text className="text-[13px] text-gray-600">{converted}</Text>
        ) : null}
      </View>
    </>
  );

  const box = "min-h-[60px] flex-row items-center gap-3 border-t border-gray-100 px-4 py-2";
  if (!onEdit) return <View className={box}>{row}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityHint={t.editAsset} className={`${box} active:opacity-60`} onPress={() => onEdit(asset)}>
      {row}
    </Pressable>
  );
}
