"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import { button, toolSize } from "@/components/ui/styles";
import { eventShareText } from "@/lib/event-share";
import { useLang } from "@/lib/i18n";
import { shareText } from "@/lib/share-text";
import type { EventDetail } from "@/types";

export default function ShareEvent({ event }: { event: EventDetail }) {
  const { t } = useLang();
  const [withExpenses, setWithExpenses] = useState(false);
  const [last, setLast] = useState<{ text: string; result: Awaited<ReturnType<typeof shareText>> } | null>(null);
  if (event.expenses.length === 0 && event.settlements.length === 0) return null;
  const text = eventShareText(event, t, withExpenses);
  // A note about an older text would send the person off to paste the wrong one.
  const result = last?.text === text ? last.result : null;

  async function share() {
    setLast(null);
    setLast({ text, result: await shareText(text) });
  }

  return (
    <section className="space-y-3 rounded-[14px] border border-gray-200 bg-surface p-5">
      <h3 className="font-semibold text-gray-800">{t.shareEvent}</h3>
      <label className="flex min-h-11 items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={withExpenses} onChange={(e) => setWithExpenses(e.target.checked)} />
        {t.shareWithExpenses}
      </label>
      <button type="button" onClick={() => void share()} className={`${button.outline} ${toolSize} w-full`}>
        <Share2 className="h-5 w-5" />
        {t.share}
      </button>
      {result === "copied" ? <p role="status" className="text-sm text-gray-600">{t.shareCopied}</p> : null}
      {result === "failed" ? <p role="alert" className="text-sm text-red-600 dark:text-red-400">{t.shareFailed}</p> : null}
    </section>
  );
}
