"use client";

import { useState } from "react";
import { Check, ChevronDown, Pencil, Trash2 } from "lucide-react";
import PersonTag from "@/components/payments/PersonTag";
import { EditPaymentDialog, EditRecurringDialog } from "@/components/payments/SeriesDialog";
import ErrorBanner from "@/components/ui/ErrorBanner";
import Modal from "@/components/ui/Modal";
import { ProgressBar } from "@/components/ui/PaidSummary";
import { button, card, dialogSize } from "@/components/ui/styles";
import { formatDayMedium, formatMonthYear } from "@/lib/calendar";
import { parseIsoMonth } from "@/lib/dates";
import { useLang } from "@/lib/i18n";
import { formatMoney, formatMoneyTotals } from "@/lib/money";
import { getInstallments, getTotalMonthly, installmentOccurrences } from "@/lib/payments";
import type { People } from "@/lib/people";
import { sumByCurrency } from "@/lib/reports";
import { sendJson } from "@/lib/send-json";
import { fillTemplate } from "@/lib/word-game";
import type { Payment, RecurringPayment, Team } from "@/types";

type Pending = { kind: "edit" | "delete"; payment: Payment } | { kind: "edit" | "delete"; recurring: RecurringPayment };

function canManage(item: { user_id: string; team_id: string | null }, meId: string | undefined, teams: Team[]): boolean {
  if (item.user_id === meId) return true;
  return !!teams.find((team) => team.id === item.team_id)?.members?.some((m) => m.user_id === meId && m.role === "owner");
}

function Tools({ name, onEdit, onDelete }: { name: string; onEdit: () => void; onDelete: () => void }) {
  const { t } = useLang();
  const tool = "flex h-11 w-11 items-center justify-center rounded-lg text-gray-600 transition hover:bg-gray-100";
  return (
    <>
      <button type="button" aria-label={`${name}: ${t.editSeries}`} onClick={onEdit} className={tool}>
        <Pencil className="h-[18px] w-[18px]" />
      </button>
      <button type="button" aria-label={`${name}: ${t.deleteSeries}`} onClick={onDelete} className={`${tool} hover:text-late`}>
        <Trash2 className="h-[18px] w-[18px]" />
      </button>
    </>
  );
}

function PaymentRow({
  payment,
  people,
  meId,
  manage,
  onAsk,
  onSaving,
  onChanged,
  onFailed,
}: {
  payment: Payment;
  people: People;
  meId?: string;
  manage: boolean;
  onAsk: (pending: Pending) => void;
  onSaving: () => void;
  onChanged: () => void;
  onFailed: (message: string) => void;
}) {
  const { t, lang } = useLang();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const money = (amount: number, currency = payment.currency) => formatMoney(amount, currency ?? "TRY", t.numberLocale);

  const unpaid = installmentOccurrences(payment).filter((o) => !o.isPaid);
  const left = formatMoneyTotals(sumByCurrency(unpaid), t.numberLocale) || money(0);

  async function setPaid(count: number) {
    setBusy(true);
    onSaving();
    const problem = await sendJson(`/api/payments/${payment.id}`, "PATCH", { paid_installments: count }, t.updateFailed);
    setBusy(false);
    if (problem) onFailed(problem);
    else onChanged();
  }

  return (
    <div className="border-t border-gray-100 first:border-t-0">
      <div className="space-y-2.5 px-4 py-3 sm:px-5">
        <div className="flex items-start gap-1">
          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="truncate text-base font-medium text-gray-900">{payment.name}</h3>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] tabular-nums text-gray-600">
              <span>
                {money(getTotalMonthly(payment))}
                {t.perMonth}
              </span>
              <span>
                {payment.paid_installments}/{payment.total_installments} {t.paid}
              </span>
              <span className="font-semibold text-gray-900">
                {left} {t.left}
              </span>
              <PersonTag people={people} userId={payment.user_id} meId={meId} you={t.you} />
            </div>
          </div>
          {manage ? (
            <Tools name={payment.name} onEdit={() => onAsk({ kind: "edit", payment })} onDelete={() => onAsk({ kind: "delete", payment })} />
          ) : null}
          <button
            type="button"
            aria-expanded={open}
            aria-label={`${payment.name}: ${t.numberOfInstallments}`}
            onClick={() => setOpen((v) => !v)}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-gray-600 transition hover:bg-gray-100"
          >
            <ChevronDown className={`h-5 w-5 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        </div>
        <ProgressBar ratio={payment.paid_installments / payment.total_installments} tone="bg-blue-600" />
      </div>
      {open
        ? getInstallments(payment).map((inst) => {
            const day = formatDayMedium(inst.dueDate, lang);
            const lines = inst.amounts?.length ? inst.amounts : [{ currency: payment.currency ?? "TRY", amount: inst.amount }];
            return (
              <div key={inst.index} className={`flex items-center border-t border-gray-100 pr-5 text-sm ${inst.isPaid ? "text-gray-600" : "text-gray-900"}`}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={inst.isPaid}
                  aria-label={fillTemplate(inst.isPaid ? t.markUnpaidLabel : t.markPaidLabel, { name: day })}
                  disabled={busy}
                  onClick={() => void setPaid(inst.isPaid ? inst.index : inst.index + 1)}
                  className="flex h-11 w-[52px] shrink-0 items-center justify-center disabled:opacity-50"
                >
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full ${
                      inst.isPaid ? "bg-green-700 text-white" : "border-2 border-gray-500"
                    }`}
                  >
                    {inst.isPaid ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                  </span>
                </button>
                <span className="flex-1">
                  {inst.index + 1}. {day}
                </span>
                <span className="font-semibold tabular-nums">{lines.map((l) => money(l.amount, l.currency)).join(" + ")}</span>
              </div>
            );
          })
        : null}
    </div>
  );
}

function RecurringRow({
  recurring,
  people,
  meId,
  manage,
  onAsk,
}: {
  recurring: RecurringPayment;
  people: People;
  meId?: string;
  manage: boolean;
  onAsk: (pending: Pending) => void;
}) {
  const { t, lang } = useLang();
  const end = parseIsoMonth(recurring.end_month?.slice(0, 7) ?? "");
  return (
    <div className="flex items-start gap-1 border-t border-gray-100 px-4 py-3 first:border-t-0 sm:px-5">
      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="truncate text-base font-medium text-gray-900">{recurring.name}</h3>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-gray-600">
          <span>{fillTemplate(t.planDay, { day: String(recurring.day_of_month) })}</span>
          <span>{recurring.currency}</span>
          <span>{end ? fillTemplate(t.planEnds, { month: formatMonthYear(end.year, end.month - 1, lang) }) : t.planNoEnd}</span>
          <PersonTag people={people} userId={recurring.user_id} meId={meId} you={t.you} />
        </div>
      </div>
      {manage ? (
        <Tools name={recurring.name} onEdit={() => onAsk({ kind: "edit", recurring })} onDelete={() => onAsk({ kind: "delete", recurring })} />
      ) : null}
    </div>
  );
}

// Every plan and reminder on its own, whatever month is open: the only place to see a series as a whole.
export default function SeriesList({
  payments,
  recurrings,
  teams,
  people,
  meId,
  onChanged,
}: {
  payments: Payment[];
  recurrings: RecurringPayment[];
  teams: Team[];
  people: People;
  meId?: string;
  onChanged: () => void;
}) {
  const { t } = useLang();
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => setPending(null);

  async function remove(target: Pending) {
    setBusy(true);
    setError(null);
    const url = "payment" in target ? `/api/payments/${target.payment.id}` : `/api/recurring/${target.recurring.id}`;
    const problem = await sendJson(url, "DELETE", undefined, t.updateFailed);
    setBusy(false);
    close();
    if (problem) setError(problem);
    else onChanged();
  }

  const failed = (message: string) => {
    setError(message);
    onChanged();
  };

  return (
    <div className="space-y-5">
      {error ? <ErrorBanner message={error} /> : null}
      {payments.length + recurrings.length === 0 ? (
        <p className="py-6 text-center text-base text-gray-600">{t.noPayments}</p>
      ) : null}
      {payments.length > 0 ? (
        <section className={card}>
          <h2 className="border-b border-gray-100 px-4 pb-3 pt-3.5 font-semibold text-gray-900 sm:px-5">{t.installmentType}</h2>
          {payments.map((p) => (
            <PaymentRow
              key={p.id}
              payment={p}
              people={people}
              meId={meId}
              manage={canManage(p, meId, teams)}
              onAsk={setPending}
              onSaving={() => setError(null)}
              onChanged={onChanged}
              onFailed={failed}
            />
          ))}
        </section>
      ) : null}
      {recurrings.length > 0 ? (
        <section className={card}>
          <h2 className="border-b border-gray-100 px-4 pb-3 pt-3.5 font-semibold text-gray-900 sm:px-5">{t.recurringType}</h2>
          {recurrings.map((r) => (
            <RecurringRow key={r.id} recurring={r} people={people} meId={meId} manage={canManage(r, meId, teams)} onAsk={setPending} />
          ))}
        </section>
      ) : null}
      {pending?.kind === "edit" && "payment" in pending ? (
        <EditPaymentDialog payment={pending.payment} onClose={close} onSaved={onChanged} />
      ) : null}
      {pending?.kind === "edit" && "recurring" in pending ? (
        <EditRecurringDialog recurring={pending.recurring} onClose={close} onSaved={onChanged} />
      ) : null}
      {pending?.kind === "delete" ? (
        <Modal title={"payment" in pending ? pending.payment.name : pending.recurring.name} locked={busy} onClose={close}>
          <p className="text-base text-gray-900">{t.deleteSeriesConfirm}</p>
          <div className="flex gap-2.5">
            <button type="button" disabled={busy} onClick={close} className={`${button.outline} ${dialogSize} flex-1`}>
              {t.cancel}
            </button>
            <button type="button" disabled={busy} onClick={() => void remove(pending)} className={`${button.danger} ${dialogSize} flex-1`}>
              {t.deleteSeries}
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
