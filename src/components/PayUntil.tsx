"use client";

import { useMemo, useState } from "react";
import { card, smallInput } from "@/components/ui/styles";
import { fromIsoDate, toIsoDate } from "@/lib/dates";
import { useLang } from "@/lib/i18n";
import { formatMoney, formatMoneyTotals } from "@/lib/money";
import { countPayments } from "@/lib/month-view";
import { endOfDay, payUntilReport, startOfDay } from "@/lib/reports";
import { fillTemplate } from "@/lib/word-game";
import type { Payment, RecurringPayment } from "@/types";

export default function PayUntil({ payments, recurrings }: { payments: Payment[]; recurrings: RecurringPayment[] }) {
  const { t } = useLang();
  const [until, setUntil] = useState(() => {
    const today = new Date();
    return toIsoDate(new Date(today.getFullYear(), today.getMonth() + 1, 0));
  });
  const { occurrences, byCurrency } = useMemo(
    () =>
      until
        ? payUntilReport(payments, recurrings, startOfDay(new Date()), endOfDay(fromIsoDate(until)))
        : { occurrences: [], byCurrency: {} },
    [payments, recurrings, until]
  );
  const missing = occurrences.filter((o) => o.amount == null).length;
  const count = countPayments(occurrences);
  const template = missing
    ? count === 1 ? t.payUntilMissingOne : t.payUntilMissing
    : count === 1 ? t.payUntilCountOne : t.payUntilCount;
  const note = count === 0 ? t.payUntilEmpty : fillTemplate(template, { n: String(count), m: String(missing) });

  return (
    <section className={`${card} space-y-3 p-[18px]`}>
      <label className="flex flex-col gap-2 text-[15px] font-semibold text-gray-900">
        {t.payUntilTitle}
        <input
          type="date"
          value={until}
          min={toIsoDate(new Date())}
          onChange={(e) => setUntil(e.target.value)}
          className={smallInput}
        />
      </label>
      <div className="space-y-0.5">
        <p className="text-2xl font-bold tabular-nums text-gray-900">
          {formatMoneyTotals(byCurrency, t.numberLocale) || formatMoney(0, "TRY", t.numberLocale)}
        </p>
        <p className="text-sm text-gray-600">{note}</p>
      </div>
    </section>
  );
}
