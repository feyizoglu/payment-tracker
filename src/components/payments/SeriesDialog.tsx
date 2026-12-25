"use client";

import { useState, type FormEvent } from "react";
import BankSelect from "@/components/ui/BankSelect";
import CurrencySelect from "@/components/ui/CurrencySelect";
import ErrorBanner from "@/components/ui/ErrorBanner";
import Modal from "@/components/ui/Modal";
import { amountInput, button, dialogSize, input, label } from "@/components/ui/styles";
import { formatMonthYear } from "@/lib/calendar";
import { parseIsoMonth } from "@/lib/dates";
import { useLang } from "@/lib/i18n";
import { formatMoney, parseAmount } from "@/lib/money";
import { sendJson } from "@/lib/send-json";
import {
  installmentSeriesState,
  installmentSeriesToBody,
  recurringSeriesState,
  recurringSeriesToBody,
  validateInstallmentSeries,
  validateRecurringSeries,
} from "@/lib/series-form";
import { fillTemplate } from "@/lib/word-game";
import type { Payment, RecurringPayment } from "@/types";

interface Props {
  onClose: () => void;
  onSaved: () => void;
}

function useSeriesSave(url: string, { onClose, onSaved }: Props) {
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messages = {
    fillRequired: t.fillRequired,
    amountPositive: t.amountPositive,
    installmentsRange: t.installmentsRange,
    installmentsBelowPaid: t.installmentsBelowPaid,
    dayRange: t.dayRange,
  };
  async function save(problem: string | null, body: unknown) {
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    const refused = await sendJson(url, "PATCH", body, t.updateFailed);
    setBusy(false);
    if (refused) return setError(refused);
    onClose();
    onSaved();
  }
  return { t, busy, error, messages, save };
}

function Buttons({ busy, onClose }: { busy: boolean; onClose: () => void }) {
  const { t } = useLang();
  return (
    <div className="flex gap-2.5">
      <button type="button" disabled={busy} onClick={onClose} className={`${button.outline} ${dialogSize} flex-1`}>
        {t.cancel}
      </button>
      <button type="submit" disabled={busy} className={`${button.primary} ${dialogSize} flex-1`}>
        {busy ? t.saving : t.save}
      </button>
    </div>
  );
}

export function EditPaymentDialog({ payment, ...actions }: Props & { payment: Payment }) {
  const { t, busy, error, messages, save } = useSeriesSave(`/api/payments/${payment.id}`, actions);
  const [form, setForm] = useState(() => installmentSeriesState(payment));
  const set = (patch: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...patch }));
  const each = parseAmount(form.amount) / Number(form.totalInstallments);

  function submit(e: FormEvent) {
    e.preventDefault();
    void save(validateInstallmentSeries(form, payment.paid_installments, messages), installmentSeriesToBody(form));
  }

  return (
    <Modal title={t.editPayment} locked={busy} onClose={actions.onClose}>
      {error ? <ErrorBanner message={error} /> : null}
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className={label}>
          {t.paymentName}
          <input type="text" value={form.name} onChange={(e) => set({ name: e.target.value })} className={input} />
        </label>
        <div className="flex items-end gap-2">
          <label className={`${label} min-w-0 flex-1`}>
            {t.totalAmount}
            <input
              type="text"
              inputMode="decimal"
              value={form.amount}
              onChange={(e) => set({ amount: e.target.value })}
              className={amountInput}
            />
          </label>
          <div className="w-28 shrink-0">
            <CurrencySelect name={t.currency} value={form.currency} onChange={(currency) => set({ currency })} />
          </div>
        </div>
        <label className={label}>
          {t.numberOfInstallments}
          <input
            type="number"
            min={Math.max(1, payment.paid_installments)}
            max={120}
            value={form.totalInstallments}
            onChange={(e) => set({ totalInstallments: e.target.value })}
            className={input}
          />
        </label>
        {each > 0 && Number.isFinite(each) ? (
          <p className="text-sm text-gray-600">
            {t.monthlyPayment}: <span className="font-semibold tabular-nums text-gray-900">{formatMoney(each, form.currency, t.numberLocale)}</span>
          </p>
        ) : null}
        <BankSelect value={form.bank} onChange={(bank) => set({ bank })} />
        <Buttons busy={busy} onClose={actions.onClose} />
      </form>
    </Modal>
  );
}

export function EditRecurringDialog({ recurring, period, ...actions }: Props & { recurring: RecurringPayment; period?: string }) {
  const { lang } = useLang();
  const { t, busy, error, messages, save } = useSeriesSave(`/api/recurring/${recurring.id}`, actions);
  const [form, setForm] = useState(() => recurringSeriesState(recurring, period));
  const set = (patch: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...patch }));

  const from = parseIsoMonth(form.amountFrom.slice(0, 7))!;

  function submit(e: FormEvent) {
    e.preventDefault();
    void save(validateRecurringSeries(form, messages), recurringSeriesToBody(form, recurring));
  }

  return (
    <Modal title={t.editReminder} locked={busy} onClose={actions.onClose}>
      {error ? <ErrorBanner message={error} /> : null}
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className={label}>
          {t.paymentName}
          <input type="text" value={form.name} onChange={(e) => set({ name: e.target.value })} className={input} />
        </label>
        <label className={label}>
          {t.monthlyAmountOptional}
          <input
            type="text"
            inputMode="decimal"
            placeholder="0,00"
            value={form.amount}
            onChange={(e) => set({ amount: e.target.value })}
            className={amountInput}
          />
          <span className="text-[13px] font-normal text-gray-600">
            {form.shownAmount
              ? fillTemplate(t.monthlyAmountFrom, { month: formatMonthYear(from.year, from.month - 1, lang) })
              : t.recurringAmountHint}
          </span>
        </label>
        <div className="flex gap-2">
          <label className={`${label} flex-1`}>
            {t.dayOfMonthLabel}
            <input type="number" min={1} max={31} value={form.dayOfMonth} onChange={(e) => set({ dayOfMonth: e.target.value })} className={input} />
          </label>
          <div className={`${label} flex-1`}>
            {t.currency}
            <CurrencySelect name={t.currency} value={form.currency} onChange={(currency) => set({ currency })} />
          </div>
        </div>
        <label className={label}>
          {t.endMonthOptional}
          <input type="month" value={form.endMonth} onChange={(e) => set({ endMonth: e.target.value })} className={input} />
        </label>
        <BankSelect value={form.bank} onChange={(bank) => set({ bank })} />
        <Buttons busy={busy} onClose={actions.onClose} />
      </form>
    </Modal>
  );
}
