"use client";

import { useState, type FormEvent } from "react";
import BankSelect from "@/components/ui/BankSelect";
import CurrencySelect from "@/components/ui/CurrencySelect";
import ErrorBanner from "@/components/ui/ErrorBanner";
import Modal from "@/components/ui/Modal";
import Pills from "@/components/ui/Pills";
import Segmented from "@/components/ui/Segmented";
import { amountInput, button, dialogSize, input, label } from "@/components/ui/styles";
import { formatMonthYear } from "@/lib/calendar";
import { dayOfIsoDate, parseIsoMonth } from "@/lib/dates";
import { useLang } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";
import {
  assignableMembers,
  computedInstallment,
  emptyPaymentForm,
  installmentCount,
  lastInstallmentMonth,
  missingStep,
  monthlyAmount,
  paymentFormToRequest,
  validatePaymentForm,
  type EntryKind,
  type PaymentFormState,
} from "@/lib/payment-form";
import { sendJson } from "@/lib/send-json";
import { fillTemplate } from "@/lib/word-game";
import type { Team } from "@/types";

const QUICK_COUNTS = ["1", "3", "6", "9", "12"];

export default function PaymentForm({
  teams,
  currentUserId,
  defaultTeamId = "",
  defaultDate,
  onClose,
  onCreated,
}: {
  teams: Team[];
  currentUserId?: string;
  defaultTeamId?: string;
  defaultDate: string; // 'yyyy-MM-dd'
  onClose: () => void;
  onCreated: () => void;
}) {
  const { t, lang } = useLang();
  const [form, setForm] = useState(() => emptyPaymentForm({ startDate: defaultDate, teamId: defaultTeamId }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof PaymentFormState>(field: K, value: PaymentFormState[K]) {
    // Changing the team invalidates the member selection made under the old team.
    setForm((prev) => ({ ...prev, [field]: value, ...(field === "teamId" ? { targetUserId: "" } : {}) }));
  }

  const isRecurring = form.entryKind === "recurring";
  const byTotal = form.inputMode === "total";
  const amountField = byTotal ? "totalAmount" : "installmentAmount";
  const members = assignableMembers(teams, form.teamId, currentUserId);
  const missing = missingStep(form, { needName: t.needName, needAmount: t.needAmount, installmentsRange: t.installmentsRange });

  // The plan in words, updated while typing, so a wrong count or amount shows before saving.
  const count = installmentCount(form);
  const each = computedInstallment(form);
  const amount = formatMoney(each, form.currency, t.numberLocale);
  const lastMonth = lastInstallmentMonth(form);
  const endMonth = parseIsoMonth(form.endMonth);
  const monthly = monthlyAmount(form);
  const planMain = isRecurring
    ? form.startDate
      ? fillTemplate(monthly ? t.planDayAmount : t.planDay, {
          day: String(dayOfIsoDate(form.startDate)),
          amount: formatMoney(monthly ?? 0, form.currency, t.numberLocale),
        })
      : ""
    : !(each > 0)
      ? t.planNoAmount
      : count === 1
        ? fillTemplate(t.planSingle, { amount })
        : fillTemplate(t.planInstallments, { n: String(count), amount });
  const planEnd = isRecurring
    ? endMonth
      ? fillTemplate(t.planEnds, { month: formatMonthYear(endMonth.year, endMonth.month - 1, lang) })
      : t.planNoEnd
    : lastMonth
      ? fillTemplate(t.planLast, { month: formatMonthYear(lastMonth.year, lastMonth.month, lang) })
      : "";

  async function submit(e: FormEvent) {
    e.preventDefault();
    const problem = validatePaymentForm(form, {
      fillRequired: t.fillRequired,
      amountPositive: t.amountPositive,
      installmentsRange: t.installmentsRange,
    });
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    const { url, body } = paymentFormToRequest(form);
    const refused = await sendJson(url, "POST", body, t.updateFailed);
    setBusy(false);
    if (refused) return setError(refused);
    onClose();
    onCreated();
  }

  return (
    <Modal title={t.addPaymentTitle} wide locked={busy} onClose={onClose}>
      {error ? <ErrorBanner message={error} /> : null}
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Segmented
          fill
          label={t.paymentTypeLabel}
          value={form.entryKind}
          options={[
            { value: "installment", content: t.installmentType },
            { value: "recurring", content: t.recurringType },
          ]}
          onChange={(next) => set("entryKind", next as EntryKind)}
        />
        <label className={label}>
          {t.paymentName}
          <input
            autoFocus
            type="text"
            placeholder={t.paymentNamePlaceholder}
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
            className={input}
          />
        </label>

        {isRecurring ? (
          <>
            <div className="space-y-1.5">
              <label htmlFor="monthly-amount" className="block text-sm font-medium text-gray-700">
                {t.monthlyAmountOptional}
              </label>
              <div className="flex gap-2">
                <input
                  id="monthly-amount"
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={form.monthlyAmount}
                  onChange={(e) => set("monthlyAmount", e.target.value)}
                  className={`${amountInput} min-w-0 flex-1`}
                />
                <div className="w-28 shrink-0">
                  <CurrencySelect name={t.currency} value={form.currency} onChange={(next) => set("currency", next)} />
                </div>
              </div>
              <p className="text-[13px] text-gray-600">{t.recurringAmountHint}</p>
            </div>
            <label className={label}>
              {t.endMonthOptional}
              <input type="month" value={form.endMonth} onChange={(e) => set("endMonth", e.target.value)} className={input} />
            </label>
          </>
        ) : (
          <>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-3 text-sm">
                <label htmlFor="payment-amount" className="font-medium text-gray-700">
                  {byTotal ? t.totalAmount : t.perInstallmentAmount}
                </label>
                <button
                  type="button"
                  onClick={() => set("inputMode", byTotal ? "installment" : "total")}
                  className="-my-3 py-3 font-semibold text-link"
                >
                  {byTotal ? t.enterInstallmentInstead : t.enterTotalInstead}
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  id="payment-amount"
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={form[amountField]}
                  onChange={(e) => set(amountField, e.target.value)}
                  className={`${amountInput} min-w-0 flex-1`}
                />
                <div className="w-28 shrink-0">
                  <CurrencySelect name={t.currency} value={form.currency} onChange={(next) => set("currency", next)} />
                </div>
              </div>
            </div>
            <div role="group" aria-label={t.numberOfInstallments} className="space-y-1.5">
              <p className="text-sm font-medium text-gray-700">{t.numberOfInstallments}</p>
              <div className="flex gap-1.5">
                {QUICK_COUNTS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={form.totalInstallments === n}
                    onClick={() => set("totalInstallments", n)}
                    className={`h-12 flex-1 rounded-[10px] border text-base font-semibold transition ${
                      form.totalInstallments === n
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-gray-300 bg-surface text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    {n}
                  </button>
                ))}
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={3}
                  aria-label={t.numberOfInstallments}
                  value={form.totalInstallments}
                  onChange={(e) => set("totalInstallments", e.target.value)}
                  className="h-12 w-[76px] shrink-0 rounded-[10px] border border-gray-400 bg-surface text-center text-base text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          </>
        )}

        <label className={label}>
          {t.firstPaymentDate}
          <input type="date" value={form.startDate} onChange={(e) => set("startDate", e.target.value)} className={input} />
        </label>
        <BankSelect value={form.bank} onChange={(next) => set("bank", next)} />
        {teams.length > 0 ? (
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-gray-700">{t.addWhere}</p>
            <Pills
              value={form.teamId}
              options={[{ value: "", label: t.personalOption }, ...teams.map((team) => ({ value: team.id, label: team.name }))]}
              onChange={(next) => set("teamId", next)}
            />
          </div>
        ) : null}
        {members.length > 0 ? (
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-gray-700">{t.addForWhom}</p>
            <Pills
              value={form.targetUserId}
              options={[{ value: "", label: t.myself }, ...members.map((m) => ({ value: m.userId, label: m.name }))]}
              onChange={(next) => set("targetUserId", next)}
            />
          </div>
        ) : null}

        <div className="space-y-3 border-t border-gray-200 pt-4">
          <div aria-live="polite" className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="text-[17px] font-semibold tabular-nums text-gray-900">{planMain}</span>
            {planEnd ? <span className="text-sm text-gray-600">{planEnd}</span> : null}
          </div>
          <button type="submit" disabled={busy || missing !== null} className={`${button.primary} ${dialogSize} w-full`}>
            {busy ? t.adding : (missing ?? t.addPayment)}
          </button>
        </div>
      </form>
    </Modal>
  );
}
