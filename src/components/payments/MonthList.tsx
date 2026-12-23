"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import OccurrenceRow from "@/components/payments/OccurrenceRow";
import { card } from "@/components/ui/styles";
import { useLang } from "@/lib/i18n";
import { formatMoneyTotals } from "@/lib/money";
import { countPayments, groupByUrgency, type UrgencyGroupId } from "@/lib/month-view";
import { occurrenceKey, savingKey } from "@/lib/occurrences";
import type { People } from "@/lib/people";
import { sumByCurrency } from "@/lib/reports";
import { fillTemplate } from "@/lib/word-game";
import { canManage } from "@/lib/teams";
import type { Occurrence, Team } from "@/types";

const TITLE_KEYS = {
  late: "groupLate",
  week: "groupWeek",
  later: "groupLater",
  unpaid: "groupUnpaid",
  due: "groupDue",
} as const satisfies Record<UrgencyGroupId, string>;

export default function MonthList({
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
      // Two amount lines in one currency share an occurrence key.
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

  if (occurrences.length === 0) return <p className="py-6 text-center text-base text-gray-600">{t.noPaymentsMonth}</p>;
  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <section key={g.id} className={card}>
          <div className="flex items-baseline justify-between gap-3 px-4 pb-3 pt-3.5 sm:px-5">
            <h2 className={`font-semibold ${g.id === "late" || g.id === "unpaid" ? "text-late" : "text-gray-900"}`}>
              {t[TITLE_KEYS[g.id]]}
            </h2>
            <span className="text-right text-sm tabular-nums text-gray-600">{sum(g.items)}</span>
          </div>
          {rows(g.items)}
        </section>
      ))}
      {paid.length > 0 ? (
        <section className={card}>
          <button
            type="button"
            aria-expanded={paidOpen}
            onClick={() => setPaidOpen((open) => !open)}
            className="flex min-h-[52px] w-full items-center gap-2.5 px-4 text-left transition hover:bg-gray-50 sm:px-5"
          >
            <span className="flex-1 font-semibold text-done">{fillTemplate(t.groupPaid, { n: String(countPayments(paid)) })}</span>
            <span className="text-sm tabular-nums text-gray-600">{sum(paid)}</span>
            <ChevronDown className={`h-[18px] w-[18px] text-gray-600 transition-transform ${paidOpen ? "rotate-180" : ""}`} />
          </button>
          {paidOpen ? rows(paid) : null}
        </section>
      ) : null}
    </div>
  );
}
