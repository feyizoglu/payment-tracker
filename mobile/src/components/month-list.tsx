import { useLang } from "@ptracker/shared/i18n";
import { formatMoneyTotals } from "@ptracker/shared/money";
import { countPayments, groupByUrgency, type UrgencyGroupId } from "@ptracker/shared/month-view";
import { sumByCurrency } from "@ptracker/shared/reports";
import { canManage } from "@ptracker/shared/teams";
import type { Occurrence, Team } from "@ptracker/shared/types";
import { fillTemplate } from "@ptracker/shared/word-game";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { OccurrenceRow } from "@/components/occurrence-row";
import { Icon } from "@/components/ui/icon";
import { occurrenceKey, savingKey } from "@/lib/occurrences";
import type { People } from "@/lib/people";

const TITLE_KEYS = {
  late: "groupLate",
  week: "groupWeek",
  later: "groupLater",
  unpaid: "groupUnpaid",
  due: "groupDue",
} as const satisfies Record<UrgencyGroupId, string>;

const LATE: UrgencyGroupId[] = ["late", "unpaid"];

export function MonthList({
  year,
  month,
  occurrences,
  people,
  meId,
  busyKeys,
  teams,
  onTogglePaid,
  onOpen,
}: {
  year: number;
  month: number; // 0-indexed
  occurrences: Occurrence[];
  people: People;
  meId?: string;
  busyKeys: string[];
  teams: Team[];
  onTogglePaid: (o: Occurrence) => void;
  onOpen: (o: Occurrence) => void;
}) {
  const { t } = useLang();
  const [paidOpen, setPaidOpen] = useState(false);
  const { groups, paid } = groupByUrgency(occurrences, year, month, new Date());
  const sum = (items: Occurrence[]) => formatMoneyTotals(sumByCurrency(items), t.numberLocale);
  const rows = (items: Occurrence[]) =>
    items.map((o, i) => (
      <OccurrenceRow
        key={`${occurrenceKey(o)}-${i}`}
        occurrence={o}
        people={people}
        meId={meId}
        busy={busyKeys.includes(savingKey(o))}
        canManage={canManage(o, meId, teams)}
        onTogglePaid={onTogglePaid}
        onOpen={onOpen}
      />
    ));

  if (occurrences.length === 0) {
    return <Text className="py-6 text-center text-[15px] text-gray-600">{t.noPaymentsMonth}</Text>;
  }
  return (
    <View className="gap-4">
      {groups.map((g) => (
        <View key={g.id} className="overflow-hidden rounded-[14px] border border-gray-200 bg-surface">
          <View className="flex-row items-baseline justify-between gap-3 px-4 pb-2.5 pt-3">
            <Text className={`text-[15px] font-semibold ${LATE.includes(g.id) ? "text-red-700" : "text-gray-900"}`}>
              {t[TITLE_KEYS[g.id]]}
            </Text>
            <Text className="shrink text-right text-[13px] text-gray-600">{sum(g.items)}</Text>
          </View>
          {rows(g.items)}
        </View>
      ))}
      {paid.length > 0 ? (
        <View className="overflow-hidden rounded-[14px] border border-gray-200 bg-surface">
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: paidOpen }}
            onPress={() => setPaidOpen((open) => !open)}
            className="min-h-[52px] flex-row items-center gap-2.5 px-4 active:opacity-60">
            <Text className="flex-1 text-[15px] font-semibold text-green-700">
              {fillTemplate(t.groupPaid, { n: String(countPayments(paid)) })}
            </Text>
            <Text className="shrink text-right text-[13px] text-gray-600">{sum(paid)}</Text>
            <Icon name={paidOpen ? "up" : "down"} size={20} />
          </Pressable>
          {paidOpen ? rows(paid) : null}
        </View>
      ) : null}
    </View>
  );
}
