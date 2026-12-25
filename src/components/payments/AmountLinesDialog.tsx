"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import DayScope, { type Scope } from "@/components/payments/DayScope";
import CurrencySelect from "@/components/ui/CurrencySelect";
import ErrorBanner from "@/components/ui/ErrorBanner";
import Modal from "@/components/ui/Modal";
import { button, dialogSize, input, label } from "@/components/ui/styles";
import { formAmounts, initialAmountLines, withDraft, type AmountLine, type EditDraft } from "@/lib/amount-lines";
import { formatDayLong } from "@/lib/calendar";
import { toIsoDate } from "@/lib/dates";
import { amountGoesForward, canApplyForward, decideEditSubmit } from "@/lib/edit-occurrence";
import { useLang } from "@/lib/i18n";
import { sendJson } from "@/lib/send-json";
import type { Occurrence, Payment, RecurringPayment } from "@/types";

// The full form for one occurrence: an amount per currency, the date, and back to the default.
export default function AmountLinesDialog({
  occurrence: o,
  payments,
  recurrings,
  draft,
  onClose,
  onSaved,
}: {
  occurrence: Occurrence;
  payments: Payment[];
  recurrings: RecurringPayment[];
  draft?: EditDraft;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t, lang } = useLang();
  const recurring = o.kind === "recurring";
  const initialDate = toIsoDate(o.dueDate);
  const [date, setDate] = useState(draft?.date ?? initialDate);
  const [scope, setScope] = useState<Scope>(draft?.scope ?? "one");
  const [initialLines] = useState(() => initialAmountLines(o, payments, recurrings));
  const [lines, setLines] = useState<AmountLine[]>(() => withDraft(initialLines, draft));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = (i: number, patch: Partial<AmountLine>) =>
    setLines((prev) => prev.map((line, at) => (at === i ? { ...line, ...patch } : line)));

  const payment = payments.find((p) => p.id === o.sourceId);
  const typed = formAmounts({ occurrence: o, payment, lines, initialLines });

  async function submit(reset: boolean) {
    const amounts = reset ? [] : typed;
    if (!amounts) return setError(t.amountPositive);
    const { url, body } = decideEditSubmit({ occurrence: o, payment, reset, scope, date, initialDate, amounts });
    setBusy(true);
    setError(null);
    const problem = await sendJson(url, "PUT", body, t.updateFailed);
    setBusy(false);
    if (problem) return setError(problem);
    onClose();
    onSaved();
  }

  return (
    <Modal title={recurring ? t.editReminder : t.editInstallment} subtitle={`${o.name}, ${formatDayLong(o.dueDate, lang)}`} locked={busy} onClose={onClose}>
      {error ? <ErrorBanner message={error} /> : null}
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void submit(false);
        }}
        className="flex flex-col gap-4"
      >
        <label className={label}>
          {t.installmentDate}
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={input} />
        </label>
        <div className="space-y-2">
          <p className="text-sm font-medium text-gray-700">{t.amounts}</p>
          {lines.map((line, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                aria-label={t.thisMonthAmount}
                value={line.amount}
                onChange={(e) => update(i, { amount: e.target.value })}
                className={`${input} min-w-0 flex-1`}
              />
              <div className="w-28 shrink-0">
                <CurrencySelect name={t.currency} value={line.currency} onChange={(currency) => update(i, { currency })} />
              </div>
              {lines.length > 1 ? (
                <button
                  type="button"
                  aria-label={t.delete}
                  onClick={() => setLines((prev) => prev.filter((_, at) => at !== i))}
                  className="flex h-11 w-9 shrink-0 items-center justify-center text-gray-600 hover:text-late"
                >
                  <X className="h-5 w-5" />
                </button>
              ) : null}
            </div>
          ))}
          <button
            type="button"
            onClick={() => setLines((prev) => [...prev, { currency: "TRY", amount: "" }])}
            className="h-11 text-[15px] font-semibold text-link"
          >
            + {t.addCurrency}
          </button>
        </div>
        {canApplyForward(o, date, initialDate, typed) ? <DayScope value={scope} recurring={recurring} withAmount={amountGoesForward(o, typed)} onChange={setScope} /> : null}
        <div className="flex gap-2.5">
          <button type="button" disabled={busy} onClick={() => void submit(true)} className={`${button.outline} ${dialogSize} flex-1`}>
            {recurring ? t.resetDay : t.resetToDefault}
          </button>
          <button type="submit" disabled={busy} className={`${button.primary} ${dialogSize} flex-1`}>
            {busy ? t.saving : t.save}
          </button>
        </div>
      </form>
    </Modal>
  );
}
