import { Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import { formatMoney, formatMoneyTotals } from "@ptracker/shared/money";
import type { PaidSummary as Summary } from "@ptracker/shared/month-view";
import type { CurrencyTotals } from "@ptracker/shared/reports";
import { fillTemplate } from "@ptracker/shared/word-game";

export function ProgressBar({ ratio, tone = "bg-green-700" }: { ratio: number; tone?: string }) {
  return (
    <View className="h-1.5 overflow-hidden rounded-full bg-gray-200">
      <View className={`h-full rounded-full ${tone}`} style={{ width: `${Math.round(Math.min(ratio, 1) * 100)}%` }} />
    </View>
  );
}

// The headline of the Payments and Reports screens: what is left, and how much is already paid.
export function PaidSummary({ label, summary, showMissing = false }: { label: string; summary: Summary; showMissing?: boolean }) {
  const { t } = useLang();
  const { currency, left, paid, due, ratio, otherLeft, otherPaid, otherDue, missing } = summary;
  const withOther = (amount: number, others: CurrencyTotals) =>
    [formatMoney(amount, currency, t.numberLocale), formatMoneyTotals(others, t.numberLocale)].filter(Boolean).join(" + ");
  const other = formatMoneyTotals(otherLeft, t.numberLocale);
  return (
    <View className="gap-2.5">
      <View>
        <Text className="text-sm text-gray-600">{label}</Text>
        <View className="flex-row flex-wrap items-baseline gap-x-2">
          <Text className="text-[34px] font-bold leading-10 text-gray-900" adjustsFontSizeToFit numberOfLines={1}>
            {formatMoney(left, currency, t.numberLocale)}
          </Text>
          {other ? <Text className="text-base font-semibold text-gray-600">+ {other}</Text> : null}
        </View>
      </View>
      <ProgressBar ratio={ratio} />
      <View className="flex-row flex-wrap justify-between gap-x-3">
        <Text className="text-[13px] text-gray-600">
          {fillTemplate(t.paidAmount, { amount: withOther(paid, otherPaid) })}
        </Text>
        <Text className="text-[13px] text-gray-600">
          {fillTemplate(t.totalOf, { amount: withOther(due, otherDue) })}
        </Text>
      </View>
      {showMissing && missing > 0 ? (
        <Text className="text-[13px] text-amber-800">{fillTemplate(t.missingAmounts, { n: String(missing) })}</Text>
      ) : null}
    </View>
  );
}
