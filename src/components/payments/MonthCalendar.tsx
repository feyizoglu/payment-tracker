"use client";

import PersonTag from "@/components/payments/PersonTag";
import { card } from "@/components/ui/styles";
import { buildCalendarWeeks, formatDayMonth, weekdayLabels } from "@/lib/calendar";
import { useLang } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";
import { countPayments, dueStatus } from "@/lib/month-view";
import { dayKey, groupOccurrencesByDay, occurrenceKey } from "@/lib/occurrences";
import { calendarKey, payersOf, personColor, type People } from "@/lib/people";
import { canManagePayment } from "@/lib/teams";
import { fillTemplate } from "@/lib/word-game";
import type { Occurrence } from "@/types";

const MAX_DOTS = 4;

function dotTone(o: Occurrence, today: Date): string {
  if (o.isPaid) return "border-green-700";
  return dueStatus(o, today).kind === "late" ? "border-red-700 bg-red-700" : "border-blue-600 bg-blue-600";
}

export default function MonthCalendar({
  year,
  month,
  people,
  meId,
  occurrences,
  day,
  onSelectDay,
  onOpen,
}: {
  year: number;
  month: number; // 0-indexed
  people: People;
  meId?: string;
  occurrences: Occurrence[];
  day: Date; // the day shown under the grid
  onSelectDay: (day: Date) => void; // also a day of a neighbouring month
  onOpen: (o: Occurrence) => void;
}) {
  const { t, lang } = useLang();
  const today = new Date();
  const byDay = new Map(groupOccurrencesByDay(occurrences).map((g) => [g.key, g.items]));
  const shown = byDay.get(dayKey(day)) ?? [];
  const key = calendarKey(occurrences, people, meId);
  return (
    <section className={card}>
      <div className="px-2.5 pb-2.5 pt-2">
        <div className="grid grid-cols-7">
          {weekdayLabels(lang).map((label) => (
            <span key={label} className="py-2 text-center text-xs font-medium text-gray-600">
              {label}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {buildCalendarWeeks(year, month)
            .flat()
            .map((date) => {
              const inside = date.getMonth() === month;
              const items = inside ? (byDay.get(dayKey(date)) ?? []) : [];
              const count = countPayments(items);
              const selected = dayKey(date) === dayKey(day);
              const isToday = dayKey(date) === dayKey(today);
              const name = formatDayMonth(date, lang);
              return (
                <button
                  key={dayKey(date)}
                  type="button"
                  aria-label={count ? fillTemplate(count === 1 ? t.paymentsOnDayOne : t.paymentsOnDay, { day: name, n: String(count) }) : name}
                  aria-pressed={selected}
                  onClick={() => onSelectDay(date)}
                  className={`flex h-[50px] flex-col items-center justify-center gap-1 rounded-[10px] ${
                    selected ? "bg-blue-50 ring-2 ring-inset ring-blue-600" : "transition hover:bg-gray-50"
                  }`}
                >
                  <span
                    className={`relative flex h-[26px] w-[26px] items-center justify-center text-sm ${
                      inside ? "text-gray-900" : "text-gray-500"
                    } ${selected || isToday ? "font-bold" : "font-medium"}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute inset-0 flex overflow-hidden rounded-full ${isToday ? "border-2 border-blue-600" : ""}`}
                    >
                      {payersOf(items, people, meId).map((id) => (
                        <span key={id} data-payer={id} className="flex-1 opacity-35" style={{ backgroundColor: personColor(people, id) }} />
                      ))}
                    </span>
                    <span className="relative">{date.getDate()}</span>
                  </span>
                  <span className="flex h-[7px] gap-[3px]">
                    {items.slice(0, MAX_DOTS).map((o, i) => (
                      <span key={`${occurrenceKey(o)}-${i}`} className={`h-[7px] w-[7px] rounded-full border-[1.5px] ${dotTone(o, today)}`} />
                    ))}
                  </span>
                </button>
              );
            })}
        </div>
        {key.length > 0 ? (
          <div className="flex flex-wrap gap-x-4 gap-y-1 px-2 pt-2 text-xs text-gray-600">
            {key.map((id) => (
              <PersonTag key={id} people={people} userId={id} meId={meId} you={t.you} />
            ))}
          </div>
        ) : null}
      </div>
      <div className="border-t border-gray-200 px-[18px] pb-3 pt-3.5">
        <h2 className="pb-1 text-[15px] font-semibold text-gray-900">{formatDayMonth(day, lang)}</h2>
        {shown.length === 0 ? <p className="py-1.5 text-sm text-gray-600">{t.noPaymentsThisDay}</p> : null}
        {shown.map((o, i) => (
          <button
            key={`${occurrenceKey(o)}-${i}`}
            type="button"
            onClick={() => onOpen(o)}
            className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-lg px-2 text-left text-sm transition hover:bg-gray-50"
          >
            <span className="min-w-0 py-1.5">
              <span className={`block truncate ${o.isPaid ? "text-gray-600" : "text-gray-900"}`}>{o.name}</span>
              <span className="block text-xs text-gray-600">
                <PersonTag people={people} userId={o.user_id} meId={meId} you={t.you} />
              </span>
            </span>
            <span className={`shrink-0 font-semibold tabular-nums ${o.amount == null && canManagePayment(o, meId) ? "text-link" : o.isPaid ? "text-gray-600" : "text-gray-900"}`}>
              {o.amount == null ? (canManagePayment(o, meId) ? t.enterAmount : t.noAmountYet) : formatMoney(o.amount, o.currency, t.numberLocale)}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
