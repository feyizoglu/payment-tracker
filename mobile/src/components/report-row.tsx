import { useLang } from "@ptracker/shared/i18n";
import { formatMoney } from "@ptracker/shared/money";
import { dueStatus } from "@ptracker/shared/month-view";
import type { Occurrence } from "@ptracker/shared/types";
import { Text, View } from "react-native";

import { dueText } from "@/lib/due-text";
import { occurrenceTypeBadge } from "@/lib/occurrences";

// Read-only occurrence row for the report lists. Deliberately not OccurrenceRow: that
// one carries mark-paid and edit actions, which a report must not offer.
export function ReportRow({ occurrence }: { occurrence: Occurrence }) {
  const { t, lang } = useLang();
  const o = occurrence;
  const today = new Date();
  const tone = o.isPaid ? "text-gray-600" : "text-gray-900";
  const line = [dueText(o, today, t, lang), occurrenceTypeBadge(o, t.everyMonth)].join(", ");
  return (
    <View className="min-h-14 flex-row items-center gap-3 border-t border-gray-100 px-4 py-2">
      <View className="flex-1 gap-0.5">
        <Text className={`text-base font-medium leading-5 ${tone}`} numberOfLines={1}>
          {o.name}
        </Text>
        <Text className={`text-[13px] ${dueStatus(o, today).kind === "late" ? "text-red-700" : "text-gray-600"}`}>
          {o.isPaid ? `${t.paidShort}, ${line}` : line}
        </Text>
      </View>
      <Text className={`text-[15px] font-semibold ${tone}`}>
        {o.amount == null ? t.noAmountYet : formatMoney(o.amount, o.currency, t.numberLocale)}
      </Text>
    </View>
  );
}
