"use client";

import { useState, type FormEvent } from "react";
import DayScope, { type Scope } from "@/components/payments/DayScope";
import ActionRow from "@/components/ui/ActionRow";
import ErrorBanner from "@/components/ui/ErrorBanner";
import Modal from "@/components/ui/Modal";
import { ProgressBar } from "@/components/ui/PaidSummary";
import { amountInput, button, dialogSize, input, label } from "@/components/ui/styles";
import { quickEditAmounts, type EditDraft } from "@/lib/amount-lines";
import { bankById } from "@/lib/banks";
import { formatDayLong } from "@/lib/calendar";
import { toIsoDate } from "@/lib/dates";
import { amountGoesForward, canApplyForward, decideEditSubmit } from "@/lib/edit-occurrence";
import { useLang } from "@/lib/i18n";
import { formatMoneyTotals } from "@/lib/money";
import { installmentOccurrences } from "@/lib/payments";
import { sumByCurrency } from "@/lib/reports";
import { sendJson } from "@/lib/send-json";
import { fillTemplate } from "@/lib/word-game";
import type { Occurrence, Payment } from "@/types";

export interface DialogTarget {
  occurrence: Occurrence;
  lines: Occurrence[]; // the same occurrence in every currency it is paid in, itself included
  payment?: Payment; // the instalment plan it belongs to
}

function PlanProgress({ occurrence, payment }: { occurrence: Occurrence; payment: Payment }) {
  const { t } = useLang();
  const open = installmentOccurrences(payment).filter((o) => !o.isPaid);
  const left = payment.total_installments - payment.paid_installments;
  return (
    <div className="space-y-2">
      <ProgressBar ratio={payment.paid_installments / payment.total_installments} tone="bg-blue-600" />
      <div className="flex flex-wrap justify-between gap-x-3 text-sm tabular-nums text-gray-600">
        <span>
          {fillTemplate(t.installmentPosition, {
            n: String((occurrence.installmentIndex ?? 0) + 1),
            total: String(payment.total_installments),
          })}
        </span>
        {left > 0 ? (
          <span>
            {fillTemplate(t.installmentsLeft, { n: String(left), amount: formatMoneyTotals(sumByCurrency(open), t.numberLocale) })}
          </span>
        ) : null}
      </div>
    </div>
  );
}

// Everything that can be done with one payment: pay it, change this month, change or delete the series.
export default function PaymentDialog({
  target,
  place,
  toggling,
  canManage,
  onClose,
  onTogglePaid,
  onChanged,
  onEditSeries,
  onMoreOptions,
}: {
  target: DialogTarget;
  place: string;
  toggling: boolean; // a paid tick is still being saved
  canManage: boolean; // someone else's payment is only shown
  onClose: () => void;
  onTogglePaid: (o: Occurrence) => void;
  onChanged: () => void; // something was saved or deleted; the lists are stale
  onEditSeries: (o: Occurrence) => void;
  onMoreOptions: (o: Occurrence, draft?: EditDraft) => void;
}) {
  const { t, lang } = useLang();
  const { occurrence: o, lines, payment } = target;
  const recurring = o.kind === "recurring";
  const initialDate = toIsoDate(o.dueDate);
  // A reminder with no amount yet opens on the amount, the one thing it is waiting for.
  const noAmount = o.amount == null;
  const [step, setStep] = useState<"view" | "edit" | "delete">(noAmount && canManage ? "edit" : "view");
  const initialAmount = o.amount == null ? "" : o.amount.toLocaleString(t.numberLocale, { maximumFractionDigits: 2 });
  const [amount, setAmount] = useState(initialAmount);
  const [date, setDate] = useState(initialDate);
  const [scope, setScope] = useState<Scope>("one");
  const [busy, setBusy] = useState(false);
  const unsaved = step === "edit" && (amount !== initialAmount || date !== initialDate);
  const [error, setError] = useState<string | null>(null);

  async function send(url: string, method: "PUT" | "DELETE", body?: unknown) {
    setBusy(true);
    setError(null);
    const problem = await sendJson(url, method, body, t.updateFailed);
    setBusy(false);
    if (problem) return setError(problem);
    onClose();
    onChanged();
  }

  const amounts = quickEditAmounts({ occurrence: o, payment, text: amount, initialText: initialAmount, moved: date !== initialDate });

  function save(e: FormEvent) {
    e.preventDefault();
    if (!amounts) return setError(t.amountPositive);
    const { url, body } = decideEditSubmit({
      occurrence: o,
      payment,
      reset: false,
      scope,
      date,
      initialDate,
      amounts,
    });
    void send(url, "PUT", body);
  }

  const leave = (action: (o: Occurrence) => void) => () => {
    if (busy) return;
    onClose();
    action(o);
  };
  // What was typed goes along to the full form.
  const draft = unsaved ? { date, amount: amount === initialAmount ? undefined : amount, scope } : undefined;
  const paidButton = (look: string) => (
    <button
      type="button"
      disabled={toggling || busy || unsaved}
      onClick={() => {
        onClose();
        onTogglePaid(o);
      }}
      className={`${look} ${dialogSize} shrink-0`}
    >
      {o.isPaid ? t.markAsUnpaid : t.markAsPaid}
    </button>
  );
  const bank = bankById(o.bank);
  const bankLink = bank ? (
    <a href={bank.site} target="_blank" rel="noopener noreferrer" className={`${button.outline} ${dialogSize} shrink-0`}>
      {fillTemplate(t.openBankSite, { bank: bank.name })}
    </a>
  ) : null;
  const seriesRows = (
    <>
      <ActionRow
        title={t.editSeries}
        hint={recurring ? t.editSeriesHintRecurring : t.editSeriesHint}
        onClick={leave(onEditSeries)}
      />
      <ActionRow title={t.deleteSeries} danger onClick={() => !busy && setStep("delete")} />
    </>
  );

  return (
    <Modal title={o.name} subtitle={`${formatDayLong(o.dueDate, lang)}, ${place}`} locked={busy} onClose={onClose}>
      {error ? <ErrorBanner message={error} /> : null}

      {step === "view" ? (
        <>
          <p className="text-[32px] font-bold leading-[38px] tabular-nums text-gray-900">
            {noAmount ? t.noAmountYet : formatMoneyTotals(sumByCurrency(lines), t.numberLocale)}
          </p>
          {payment ? <PlanProgress occurrence={o} payment={payment} /> : null}
          {bankLink}
          {canManage ? (
            <>
              {paidButton(button.primary)}
              <div>
                {/* The short form holds one amount; an occurrence paid in several currencies needs the full one. */}
                <ActionRow
                  title={recurring ? t.editThisMonth : t.editThisInstallment}
                  hint={t.editThisHint}
                  onClick={lines.length > 1 ? leave(onMoreOptions) : () => setStep("edit")}
                />
                {seriesRows}
              </div>
            </>
          ) : null}
        </>
      ) : null}

      {step === "edit" ? (
        <form onSubmit={save} className="flex flex-col gap-4">
          <label className={label}>
            {t.thisMonthAmount}
            <input
              autoFocus
              type="text"
              inputMode="decimal"
              placeholder="0,00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={amountInput}
            />
          </label>
          <label className={label}>
            {t.installmentDate}
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={input} />
          </label>
          {canApplyForward(o, date, initialDate, amounts) ? <DayScope value={scope} recurring={recurring} withAmount={amountGoesForward(o, amounts)} onChange={setScope} /> : null}
          <button type="submit" disabled={busy} className={`${button.primary} ${dialogSize}`}>
            {busy ? t.saving : t.save}
          </button>
          {noAmount ? paidButton(button.outline) : null}
          {noAmount ? bankLink : null}
          <div>
            <ActionRow title={t.moreEditOptions} onClick={leave((opened) => onMoreOptions(opened, draft))} />
            {noAmount ? seriesRows : null}
          </div>
        </form>
      ) : null}

      {step === "delete" ? (
        <>
          <p className="text-base text-gray-900">{t.deleteSeriesConfirm}</p>
          <div className="flex gap-2.5">
            <button type="button" disabled={busy} onClick={() => setStep(noAmount ? "edit" : "view")} className={`${button.outline} ${dialogSize} flex-1`}>
              {t.cancel}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void send(`/api/${recurring ? "recurring" : "payments"}/${o.sourceId}`, "DELETE")}
              className={`${button.danger} ${dialogSize} flex-1`}
            >
              {t.deleteSeries}
            </button>
          </div>
        </>
      ) : null}
    </Modal>
  );
}
