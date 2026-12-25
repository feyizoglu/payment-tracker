"use client";

import { Check } from "lucide-react";
import PersonTag from "@/components/payments/PersonTag";
import { dueText } from "@/lib/due-text";
import { useLang } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";
import { dueStatus } from "@/lib/month-view";
import { occurrenceTypeBadge } from "@/lib/occurrences";
import type { People } from "@/lib/people";
import { fillTemplate } from "@/lib/word-game";
import type { Occurrence } from "@/types";

const DUE_TONE = { late: "font-semibold text-late", today: "font-semibold text-link", tomorrow: "", date: "" };

export default function OccurrenceRow({
  occurrence: o,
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
  const today = new Date();
  const tone = o.isPaid ? "text-gray-600" : "text-gray-900";
  return (
    <div className="flex items-center border-t border-gray-100">
      <button
        type="button"
        role="checkbox"
        aria-checked={o.isPaid}
        aria-label={fillTemplate(o.isPaid ? t.markUnpaidLabel : t.markPaidLabel, { name: o.name })}
        disabled={busy || !canManage}
        onClick={() => onTogglePaid(o)}
        className="group flex h-16 w-[52px] shrink-0 items-center justify-center disabled:opacity-50"
      >
        <span
          className={`flex h-[26px] w-[26px] items-center justify-center rounded-full transition ${
            o.isPaid ? "bg-green-700 text-white" : "border-2 border-gray-500 group-hover:border-green-700"
          }`}
        >
          {o.isPaid ? <Check className="h-4 w-4" strokeWidth={3} /> : null}
        </span>
      </button>
      <button
        type="button"
        onClick={() => onOpen(o)}
        className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2.5 pr-4 text-left transition hover:bg-gray-50"
      >
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className={`block truncate text-base font-medium leading-5 ${tone}`}>{o.name}</span>
          <span className="flex items-center gap-2 whitespace-nowrap text-[13px] text-gray-600">
            <span className={DUE_TONE[dueStatus(o, today).kind]}>{dueText(o, today, t, lang)}</span>
            <span>{occurrenceTypeBadge(o, t.everyMonth)}</span>
            <PersonTag people={people} userId={o.user_id} meId={meId} you={t.you} />
          </span>
        </span>
        {o.amount == null && !canManage ? (
          <span className="shrink-0 text-sm text-gray-600">{t.noAmountYet}</span>
        ) : o.amount == null ? (
          <span className="shrink-0 rounded-lg bg-blue-50 px-2.5 py-1.5 text-sm font-semibold text-link">{t.enterAmount}</span>
        ) : (
          <span className={`shrink-0 text-base font-semibold tabular-nums ${tone}`}>
            {formatMoney(o.amount, o.currency, t.numberLocale)}
          </span>
        )}
      </button>
    </div>
  );
}
