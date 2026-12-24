import { Text, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import { paidSummaryText, type PaidSummary as Summary } from "@ptracker/shared/month-view";
import { fillTemplate } from "@ptracker/shared/word-game";

export function ProgressBar({ ratio, tone = "bg-green-700" }: { ratio: number; tone?: string }) {
  return (
    <View className="h-1.5 overflow-hidden rounded-full bg-gray-200">
      <View className={`h-full rounded-full ${tone}`} style={{ width: `${Math.round(Math.min(ratio, 1) * 100)}%` }} />
    </View>
  );
}

// The headline of the Payments and Reports screens: what is left, and how much is already paid.
export function PaidSummary({ label, summary }: { label: string; summary: Summary }) {
  const { t } = useLang();
  const { left, otherLeft, paid, due } = paidSummaryText(summary, t.numberLocale);
  return (
    <View className="gap-2.5">
      <View>
        <Text className="text-sm text-gray-600">{label}</Text>
        <View className="flex-row flex-wrap items-baseline gap-x-2">
          <Text className="text-[34px] font-bold leading-10 text-gray-900" adjustsFontSizeToFit numberOfLines={1}>
            {left}
          </Text>
          {otherLeft ? <Text className="text-base font-semibold text-gray-600">+ {otherLeft}</Text> : null}
        </View>
      </View>
      <ProgressBar ratio={summary.ratio} />
      <View className="flex-row flex-wrap justify-between gap-x-3">
        <Text className="text-[13px] text-gray-600">
          {fillTemplate(t.paidAmount, { amount: paid })}
        </Text>
        <Text className="text-[13px] text-gray-600">
          {fillTemplate(t.totalOf, { amount: due })}
        </Text>
      </View>
      {summary.missing > 0 ? (
        <Text className="text-[13px] text-amber-800">{fillTemplate(summary.missing === 1 ? t.missingAmountsOne : t.missingAmounts, { n: String(summary.missing) })}</Text>
      ) : null}
    </View>
  );
}
