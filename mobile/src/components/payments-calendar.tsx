import { useLang } from "@ptracker/shared/i18n";
import { countPayments, dueStatus } from "@ptracker/shared/month-view";
import { canManage } from "@ptracker/shared/teams";
import type { Occurrence, Team } from "@ptracker/shared/types";
import { fillTemplate } from "@ptracker/shared/word-game";
import { useMemo } from "react";
import { PanResponder, Pressable, Text, View } from "react-native";

import { OccurrenceRow } from "@/components/occurrence-row";
import { buildCalendarWeeks, formatDayMonth, shownCalendarDay, weekdayLabels } from "@/lib/calendar";
import { dayKey, groupOccurrencesByDay, occurrenceKey, savingKey } from "@/lib/occurrences";
import type { People } from "@/lib/people";

const SWIPE_START = 20;
const SWIPE_DISTANCE = 40;

// Paid is an outline, so the states also differ without colour.
function dotClass(o: Occurrence, today: Date): string {
  if (o.isPaid) return "border-[1.5px] border-green-700";
  return dueStatus(o, today).kind === "late" ? "bg-red-700" : "bg-blue-600";
}

export function PaymentsCalendar({
  year,
  month,
  occurrences,
  people,
  meId,
  selectedDay,
  onSelectDay,
  onShiftMonth,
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
  selectedDay: Date | null;
  onSelectDay: (d: Date) => void; // also a day of a neighbouring month
  onShiftMonth: (delta: number) => void;
  busyKeys: string[];
  teams: Team[];
  onTogglePaid: (o: Occurrence) => void;
  onOpen: (o: Occurrence) => void;
}) {
  const { t, lang } = useLang();
  const weekdays = useMemo(() => weekdayLabels(lang), [lang]);
  const weeks = useMemo(() => buildCalendarWeeks(year, month), [year, month]);
  const byDay = useMemo(() => {
    const map = new Map<string, Occurrence[]>();
    for (const g of groupOccurrencesByDay(occurrences)) map.set(dayKey(g.date), g.items);
    return map;
  }, [occurrences]);

  const swipe = useMemo(() => {
    // React Native counts `dx` from 0 again once the gesture is taken over.
    let before = 0;
    return PanResponder.create({
      // Only a clearly sideways move, or taps on a day and scrolling the page would be lost.
      onMoveShouldSetPanResponder: (_e, g) => {
        before = g.dx;
        return Math.abs(g.dx) > SWIPE_START && Math.abs(g.dx) > 2 * Math.abs(g.dy);
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_e, g) => {
        const distance = before + g.dx;
        if (Math.abs(distance) >= SWIPE_DISTANCE) onShiftMonth(distance < 0 ? 1 : -1);
      },
    });
  }, [onShiftMonth]);

  const today = new Date();
  const todayKey = dayKey(today);
  const shownDay = shownCalendarDay(selectedDay, year, month, today);
  const shownKey = dayKey(shownDay);
  const shownItems = byDay.get(shownKey) ?? [];

  return (
    <View className="gap-4">
      <View {...swipe.panHandlers} className="rounded-[14px] border border-gray-200 bg-surface px-2 pb-2.5 pt-1.5">
        <View className="flex-row">
          {weekdays.map((d) => (
            <Text key={d} className="flex-1 py-2 text-center text-xs font-medium text-gray-600">{d}</Text>
          ))}
        </View>
        {weeks.map((week, wi) => (
          <View key={wi} className="flex-row">
            {week.map((day) => {
              const key = dayKey(day);
              const inMonth = day.getMonth() === month;
              const items = inMonth ? (byDay.get(key) ?? []) : [];
              const count = countPayments(items);
              const selected = inMonth && shownKey === key;
              const isToday = inMonth && todayKey === key;
              const name = formatDayMonth(day, lang);
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={
                    count > 0 ? fillTemplate(count === 1 ? t.paymentsOnDayOne : t.paymentsOnDay, { day: name, n: String(count) }) : name
                  }
                  onPress={() => onSelectDay(day)}
                  className={`h-[50px] flex-1 items-center justify-center gap-1 rounded-[10px] border-2 ${
                    selected ? "border-blue-600 bg-blue-50" : "border-transparent"
                  }`}>
                  <View className={`h-[26px] w-[26px] items-center justify-center rounded-full ${isToday ? "bg-brand" : ""}`}>
                    <Text
                      className={`text-sm ${isToday || selected ? "font-bold" : "font-medium"} ${
                        isToday ? "text-brand-fg" : inMonth ? "text-gray-900" : "text-gray-500"
                      }`}>
                      {day.getDate()}
                    </Text>
                  </View>
                  <View className="h-[7px] flex-row gap-[3px]">
                    {items.slice(0, 4).map((o, i) => (
                      <View key={`${occurrenceKey(o)}-${i}`} testID="dot" className={`h-[7px] w-[7px] rounded-full ${dotClass(o, today)}`} />
                    ))}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      <View className="overflow-hidden rounded-[14px] border border-gray-200 bg-surface">
        <Text className="px-4 pb-2.5 pt-3 text-[15px] font-semibold text-gray-900">{formatDayMonth(shownDay, lang)}</Text>
        {shownItems.length === 0 ? (
          <Text className="px-4 pb-[18px] pt-1 text-[15px] text-gray-600">{t.noPaymentsThisDay}</Text>
        ) : (
          shownItems.map((o, i) => (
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
          ))
        )}
      </View>
    </View>
  );
}
