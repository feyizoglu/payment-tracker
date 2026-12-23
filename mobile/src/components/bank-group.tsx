import { assetTotalIn, canManageAsset, formatPreferred } from "@ptracker/shared/economy";
import type { Asset, ExchangeRates, FiatCurrency, Team } from "@ptracker/shared/types";
import { useLang } from "@ptracker/shared/i18n";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { AssetRow } from "@/components/asset-row";
import { Icon } from "@/components/ui/icon";

// One collapsible card per bank, with the bank's own subtotal in the display currency.
export function BankGroup({
  bankName,
  assets,
  rates,
  preferredCurrency,
  currentUserId,
  teams,
  onEdit,
  onAdd,
}: {
  bankName: string;
  assets: Asset[];
  rates: ExchangeRates | null;
  preferredCurrency: FiatCurrency;
  currentUserId: string | undefined;
  teams: Team[];
  onEdit: (asset: Asset) => void;
  onAdd: (bankName: string) => void;
}) {
  const { t } = useLang();
  const [expanded, setExpanded] = useState(true);
  const subtotal = assetTotalIn(assets, preferredCurrency, rates);

  return (
    <View className="overflow-hidden rounded-[14px] border border-gray-200 bg-surface">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        className="min-h-14 flex-row items-center gap-2.5 px-4 active:opacity-60"
        onPress={() => setExpanded((prev) => !prev)}>
        <Text className="flex-1 text-base font-semibold text-gray-900" numberOfLines={1}>
          {bankName}
        </Text>
        {subtotal != null ? (
          <Text className="text-[15px] font-semibold text-gray-900">
            {formatPreferred(subtotal, preferredCurrency, t.numberLocale)}
          </Text>
        ) : null}
        <Icon name={expanded ? "up" : "down"} size={20} />
      </Pressable>

      {expanded ? (
        <>
          {assets.map((asset) => (
            <AssetRow
              key={asset.id}
              asset={asset}
              rates={rates}
              preferredCurrency={preferredCurrency}
              mine={asset.user_id === currentUserId}
              onEdit={canManageAsset(asset, currentUserId, teams) ? onEdit : undefined}
            />
          ))}
          <Pressable
            accessibilityRole="button"
            className="min-h-11 justify-center border-t border-gray-100 px-4 active:opacity-60"
            onPress={() => onAdd(bankName)}>
            <Text className="text-sm font-semibold text-blue-700">+ {t.addAsset}</Text>
          </Pressable>
        </>
      ) : null}
    </View>
  );
}
