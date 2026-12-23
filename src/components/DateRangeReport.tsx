"use client";

import { useMemo, useState } from "react";
import PersonTag from "@/components/payments/PersonTag";
import Modal from "@/components/ui/Modal";
import PaidSummary from "@/components/ui/PaidSummary";
import Pills from "@/components/ui/Pills";
import { card, input, label } from "@/components/ui/styles";
import { formatDayWithWeekday, formatMonthYear } from "@/lib/calendar";
import { fromIsoDate } from "@/lib/dates";
import { useLang } from "@/lib/i18n";
import { formatMoney, formatMoneyTotals } from "@/lib/money";
import { summarizePaid } from "@/lib/month-view";
import { groupOccurrencesByMonth, occurrenceKey, occurrenceTypeBadge } from "@/lib/occurrences";
import type { People } from "@/lib/people";
import { presetOf, presetRanges, type PresetId } from "@/lib/report-view";
import { endOfDay, rangeReport, sumByCurrency } from "@/lib/reports";
import type { Payment, RecurringPayment } from "@/types";

export default function DateRangeReport({
  payments,
  recurrings = [],
  people = {},
  meId,
  onClose,
}: {
  payments: Payment[];
  recurrings?: RecurringPayment[];
  people?: People;
  meId?: string;
  onClose: () => void;
}) {
  const { t, lang } = useLang();
  const [range, setRange] = useState(() => presetRanges(new Date()).month);
  const occurrences = useMemo(
    () =>
      // A cleared date field is a range still being typed.
      range.start && range.end
        ? rangeReport(payments, recurrings, fromIsoDate(range.start), endOfDay(fromIsoDate(range.end))).occurrences
        : [],
    [payments, recurrings, range]
  );

  return (
    <Modal title={t.tabReports} wide onClose={onClose}>
      <Pills
        value={presetOf(range, new Date())}
        options={[
          { value: "month", label: t.presetMonth },
          { value: "days", label: t.presetDays },
          { value: "quarter", label: t.presetQuarter },
        ]}
        onChange={(next) => setRange(presetRanges(new Date())[next as PresetId])}
      />
      <div className="flex gap-2.5">
        <label className={`${label} min-w-0 flex-1`}>
          {t.startDate}
          <input type="date" value={range.start} onChange={(e) => setRange((r) => ({ ...r, start: e.target.value }))} className={input} />
        </label>
        <label className={`${label} min-w-0 flex-1`}>
          {t.endDate}
          <input type="date" value={range.end} onChange={(e) => setRange((r) => ({ ...r, end: e.target.value }))} className={input} />
        </label>
      </div>
      <PaidSummary label={t.remainingInRange} summary={summarizePaid(occurrences)} />
      {occurrences.length === 0 ? <p className="py-4 text-center text-base text-gray-600">{t.noPaymentsRange}</p> : null}
      {groupOccurrencesByMonth(occurrences).map((group) => (
        <section key={group.key} className={`${card} shrink-0`}>
          <div className="flex items-baseline justify-between gap-3 px-4 pb-2.5 pt-3">
            <h3 className="text-[15px] font-semibold text-gray-900">{formatMonthYear(group.year, group.month, lang)}</h3>
            <span className="text-right text-[13px] tabular-nums text-gray-600">
              {formatMoneyTotals(sumByCurrency(group.items), t.numberLocale)}
            </span>
          </div>
          {group.items.map((o, i) => (
            <div key={`${occurrenceKey(o)}-${i}`} className="flex items-center gap-3 border-t border-gray-100 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <p className={`truncate text-base font-medium ${o.isPaid ? "text-gray-600" : "text-gray-900"}`}>{o.name}</p>
                <p className="flex items-center gap-2 whitespace-nowrap text-[13px] text-gray-600">
                  <span>{formatDayWithWeekday(o.dueDate, lang)}</span>
                  <span>{occurrenceTypeBadge(o, t.everyMonth)}</span>
                  {o.isPaid ? <span className="font-semibold text-done">{t.paidShort}</span> : null}
                  <PersonTag people={people} userId={o.user_id} meId={meId} you={t.you} />
                </p>
              </div>
              <span className={`shrink-0 tabular-nums ${o.amount == null ? "text-sm text-gray-600" : `text-base font-semibold ${o.isPaid ? "text-gray-600" : "text-gray-900"}`}`}>
                {o.amount == null ? t.noAmountYet : formatMoney(o.amount, o.currency, t.numberLocale)}
              </span>
            </div>
          ))}
        </section>
      ))}
    </Modal>
  );
}
