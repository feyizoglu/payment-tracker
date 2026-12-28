import { useLang } from "@ptracker/shared/i18n";
import { countPayments, dueStatus } from "@ptracker/shared/month-view";
import { canManagePayment } from "@ptracker/shared/teams";
import type { Occurrence } from "@ptracker/shared/types";
import { fillTemplate } from "@ptracker/shared/word-game";
import { memo, useMemo } from "react";
import { Pressable, Text, View } from "react-native";

import { MonthPager } from "@/components/month-pager";
import { OccurrenceRow } from "@/components/occurrence-row";
import { buildCalendarWeeks, formatDayMonth, shownCalendarDay, weekdayLabels } from "@/lib/calendar";
import { dayKey, groupOccurrencesByDay, occurrenceKey, savingKey } from "@/lib/occurrences";
import { calendarKey, payersOf, personColor, type People } from "@/lib/people";

const DAY_HEIGHT = 50;

// Paid is an outline, so the states also differ without colour.
function dotClass(o: Occurrence, today: Date): string {
  if (o.isPaid) return "border-[1.5px] border-green-700";
  return dueStatus(o, today).kind === "late" ? "bg-red-700" : "bg-blue-600";
}

function occurrencesByDay(occurrences: Occurrence[]): Map<string, Occurrence[]> {
  return new Map(groupOccurrencesByDay(occurrences).map((g) => [dayKey(g.date), g.items]));
}

// Three months are drawn at once, so a tap on a day must not draw the other two again.
const MonthGrid = memo(function MonthGrid({
  year,
  month,
  occurrencesOf,
  people,
  meId,
  chosenKey,
  todayKey,
  onSelectDay,
}: {
  year: number;
  month: number;
  occurrencesOf: (year: number, month: number) => Occurrence[];
  people: People;
  meId?: string;
  chosenKey: string;
  todayKey: string;
  onSelectDay: (d: Date) => void;
}) {
  const { t, lang } = useLang();
  const today = new Date();
  const byDay = useMemo(() => occurrencesByDay(occurrencesOf(year, month)), [occurrencesOf, year, month]);
  return buildCalendarWeeks(year, month).map((week, wi) => (
    <View key={wi} className="flex-row">
      {week.map((day) => {
        const key = dayKey(day);
        const inMonth = day.getMonth() === month;
        const items = inMonth ? (byDay.get(key) ?? []) : [];
        const count = countPayments(items);
        const selected = inMonth && chosenKey === key;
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
            style={{ height: DAY_HEIGHT }}
            className={`flex-1 items-center justify-center gap-1 rounded-[10px] border-2 ${
              selected ? "border-blue-600 bg-blue-50" : "border-transparent"
            }`}>
            <View className="h-[26px] w-[26px] items-center justify-center">
              <View className={`absolute inset-0 flex-row overflow-hidden rounded-full ${isToday ? "border-2 border-brand" : ""}`}>
                {payersOf(items, people, meId).map((id) => (
                  <View key={id} testID="payer" className="flex-1 opacity-35" style={{ backgroundColor: personColor(people, id) }} />
                ))}
              </View>
              <Text
                className={`text-sm ${isToday || selected ? "font-bold" : "font-medium"} ${
                  inMonth ? "text-gray-900" : "text-gray-500"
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
  ));
});

export function PaymentsCalendar({
  year,
  month,
  occurrencesOf,
  people,
  meId,
  selectedDay,
  onSelectDay,
  onShiftMonth,
  busyKeys,
  onTogglePaid,
  onOpen,
}: {
  year: number;
  month: number; // 0-indexed
  occurrencesOf: (year: number, month: number) => Occurrence[];
  people: People;
  meId?: string;
  selectedDay: Date | null;
  onSelectDay: (d: Date) => void; // also a day of a neighbouring month
  onShiftMonth: (delta: number) => void;
  busyKeys: string[];
  onTogglePaid: (o: Occurrence) => void;
  onOpen: (o: Occurrence) => void;
}) {
  const { t, lang } = useLang();
  const weekdays = useMemo(() => weekdayLabels(lang), [lang]);
  const today = new Date();
  const shownDay = shownCalendarDay(selectedDay, year, month, today);
  const shownKey = dayKey(shownDay);
  const monthItems = useMemo(() => occurrencesOf(year, month), [occurrencesOf, year, month]);
  const byDay = useMemo(() => occurrencesByDay(monthItems), [monthItems]);
  const shownItems = byDay.get(shownKey) ?? [];
  const key = calendarKey(monthItems, people, meId);

  const renderMonth = (y: number, m: number) => {
    // A neighbour already shows the day it will open on.
    const chosenKey = y === year && m === month ? shownKey : dayKey(shownCalendarDay(null, y, m, today));
    return (
      <MonthGrid
        year={y}
        month={m}
        occurrencesOf={occurrencesOf}
        people={people}
        meId={meId}
        chosenKey={chosenKey}
        todayKey={dayKey(today)}
        onSelectDay={onSelectDay}
      />
    );
  };

  return (
    <View className="gap-4">
      <View className="rounded-[14px] border border-gray-200 bg-surface px-2 pb-2.5 pt-1.5">
        <MonthPager
          year={year}
          month={month}
          header={
            <View className="flex-row">
              {weekdays.map((d) => (
                <Text key={d} className="flex-1 py-2 text-center text-xs font-medium text-gray-600">{d}</Text>
              ))}
            </View>
          }
          heightOf={(y, m) => buildCalendarWeeks(y, m).length * DAY_HEIGHT}
          renderMonth={renderMonth}
          onShiftMonth={onShiftMonth}
        />
        {key.length > 0 ? (
          <View className="flex-row flex-wrap gap-x-4 gap-y-1 px-2 pt-2">
            {key.map((id) => (
              <View key={id} className="shrink flex-row items-center gap-2">
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  className="h-4 w-4 items-center justify-center rounded-full"
                  style={{ backgroundColor: personColor(people, id) }}>
                  <Text className="text-[10px] font-bold leading-4 text-white">{people[id].name[0]?.toUpperCase()}</Text>
                </View>
                <Text className="shrink text-[13px] text-gray-600" numberOfLines={1}>{id === meId ? t.you : people[id].name}</Text>
              </View>
            ))}
          </View>
        ) : null}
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
              canManage={canManagePayment(o, meId)}
              onTogglePaid={onTogglePaid}
              onOpen={onOpen}
            />
          ))
        )}
      </View>
    </View>
  );
}
