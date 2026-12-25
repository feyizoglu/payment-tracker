import { useLang } from "@ptracker/shared/i18n";
import { formatMoney } from "@ptracker/shared/money";
import { dueStatus } from "@ptracker/shared/month-view";
import type { Occurrence } from "@ptracker/shared/types";
import { fillTemplate } from "@ptracker/shared/word-game";
import { Pressable, Text, View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { dueText } from "@/lib/due-text";
import { occurrenceTypeBadge } from "@/lib/occurrences";
import { personColor, type People } from "@/lib/people";

const DUE_TONE = {
  late: "font-semibold text-red-700",
  today: "font-semibold text-blue-700",
  tomorrow: "text-gray-600",
  date: "text-gray-600",
};

export function OccurrenceRow({
  occurrence,
  people,
  meId,
  busy,
  canManage,
  onTogglePaid,
  onOpen,
}: {
  occurrence: Occurrence;
  people: People;
  meId?: string;
  busy: boolean;
  canManage: boolean; // the server refuses a tick on someone else's payment
  onTogglePaid: (o: Occurrence) => void;
  onOpen: (o: Occurrence) => void;
}) {
  const { t, lang } = useLang();
  const o = occurrence;
  const owner = people[o.user_id];
  const today = new Date();
  const tone = o.isPaid ? "text-gray-600" : "text-gray-900";
  return (
    <View className="flex-row items-center border-t border-gray-100">
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: o.isPaid, disabled: busy || !canManage }}
        accessibilityLabel={fillTemplate(o.isPaid ? t.markUnpaidLabel : t.markPaidLabel, { name: o.name })}
        disabled={busy || !canManage}
        onPress={() => onTogglePaid(o)}
        className="h-16 w-[52px] items-center justify-center disabled:opacity-50">
        <View
          className={`h-[26px] w-[26px] items-center justify-center rounded-full ${
            o.isPaid ? "bg-[#15803D]" : "border-2 border-gray-500"
          }`}>
          {o.isPaid ? <Icon name="check" size={16} tone="onColor" /> : null}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => onOpen(o)}
        className="min-h-16 flex-1 flex-row items-center gap-3 py-2.5 pr-4 active:opacity-60">
        <View className="flex-1 gap-0.5">
          <Text className={`text-base font-medium leading-5 ${tone}`} numberOfLines={1}>
            {o.name}
          </Text>
          <View className="flex-row items-center gap-2">
            <Text className={`text-[13px] ${DUE_TONE[dueStatus(o, today).kind]}`}>{dueText(o, today, t, lang)}</Text>
            <Text className="text-[13px] text-gray-600">{occurrenceTypeBadge(o, t.everyMonth)}</Text>
            {owner ? (
              <>
                <View
                  className="h-4 w-4 items-center justify-center rounded-full"
                  style={{ backgroundColor: personColor(people, o.user_id) }}>
                  <Text className="text-[10px] font-bold leading-4 text-white">{owner.name[0]?.toUpperCase()}</Text>
                </View>
                <Text className="shrink text-[13px] text-gray-600" numberOfLines={1}>
                  {o.user_id === meId ? t.you : owner.name}
                </Text>
              </>
            ) : null}
          </View>
        </View>
        {o.amount == null && !canManage ? (
          <Text className="text-sm text-gray-600">{t.noAmountYet}</Text>
        ) : o.amount == null ? (
          <View className="rounded-lg bg-blue-50 px-2.5 py-1.5">
            <Text className="text-sm font-semibold text-blue-700">{t.enterAmount}</Text>
          </View>
        ) : (
          <Text className={`text-base font-semibold ${tone}`}>{formatMoney(o.amount, o.currency, t.numberLocale)}</Text>
        )}
      </Pressable>
    </View>
  );
}
