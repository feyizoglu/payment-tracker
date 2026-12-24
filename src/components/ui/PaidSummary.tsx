"use client";

import { useLang } from "@/lib/i18n";
import { paidSummaryText, type PaidSummary as Summary } from "@/lib/month-view";
import { fillTemplate } from "@/lib/word-game";

export function ProgressBar({ ratio, tone = "bg-green-700" }: { ratio: number; tone?: string }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-gray-200">
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.round(Math.min(ratio, 1) * 100)}%` }} />
    </div>
  );
}

export default function PaidSummary({ label, summary }: { label: string; summary: Summary }) {
  const { t } = useLang();
  const { left, otherLeft, paid, due } = paidSummaryText(summary, t.numberLocale);
  return (
    <section className="space-y-2.5 tabular-nums">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <p className="text-sm text-gray-600">{label}</p>
          <p className="flex flex-wrap items-baseline gap-x-2.5">
            <span className="text-[34px] font-bold leading-10 text-gray-900 sm:text-[40px] sm:leading-[46px]">{left}</span>
            {otherLeft ? <span className="text-lg font-semibold text-gray-600">+ {otherLeft}</span> : null}
          </p>
        </div>
        <p className="text-sm leading-6 text-gray-600">{fillTemplate(t.paidOfTotal, { paid, due })}</p>
      </div>
      <ProgressBar ratio={summary.ratio} />
      {summary.missing > 0 ? (
        <p className="text-[13px] text-note">{fillTemplate(summary.missing === 1 ? t.missingAmountsOne : t.missingAmounts, { n: String(summary.missing) })}</p>
      ) : null}
    </section>
  );
}
