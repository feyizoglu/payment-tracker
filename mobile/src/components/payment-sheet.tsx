import { quickEditAmounts, type EditDraft } from "@ptracker/shared/amount-lines";
import { bankById } from "@ptracker/shared/banks";
import { amountGoesForward, canApplyForward, decideEditSubmit } from "@ptracker/shared/edit-occurrence";
import { useLang } from "@ptracker/shared/i18n";
import { formatMoneyTotals } from "@ptracker/shared/money";
import { installmentOccurrences } from "@ptracker/shared/payments";
import { sumByCurrency } from "@ptracker/shared/reports";
import type { Occurrence, Payment } from "@ptracker/shared/types";
import { fillTemplate } from "@ptracker/shared/word-game";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";

import { BottomSheet } from "@/components/ui/bottom-sheet";
import { DateField } from "@/components/ui/date-field";
import { ErrorBanner } from "@/components/ui/error-banner";
import { IconButton } from "@/components/ui/icon-button";
import { ProgressBar } from "@/components/ui/paid-summary";
import { PrimaryButton } from "@/components/ui/primary-button";
import { RadioGroup } from "@/components/ui/radio-group";
import { TextField } from "@/components/ui/text-field";
import { useAuth } from "@/lib/auth-context";
import { formatDayLong } from "@/lib/calendar";
import { fromIsoDate, toIsoDate } from "@/lib/dates";
import { occurrenceKey } from "@/lib/occurrences";
import { openBank } from "@/lib/open-bank";

export interface SheetTarget {
  occurrence: Occurrence;
  lines: Occurrence[]; // the same occurrence in every currency it is paid in, itself included
  payment?: Payment; // the instalment plan it belongs to
}

interface SheetActions {
  onClose: () => void;
  onTogglePaid: (o: Occurrence) => void;
  onChanged: () => void; // something was saved or deleted; the lists are stale
  onEditSeries: (o: Occurrence) => void;
  onMoreOptions: (o: Occurrence, draft?: EditDraft) => void;
}

function ActionRow({ title, hint, danger = false, onPress }: { title: string; hint?: string; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className="min-h-[52px] justify-center gap-0.5 border-t border-gray-200 py-2.5 active:opacity-60">
      <Text className={`text-base font-medium ${danger ? "text-red-700" : "text-gray-900"}`}>{title}</Text>
      {hint ? <Text className="text-[13px] text-gray-600">{hint}</Text> : null}
    </Pressable>
  );
}

function PlanProgress({ occurrence, payment }: { occurrence: Occurrence; payment: Payment }) {
  const { t } = useLang();
  const open = installmentOccurrences(payment).filter((o) => !o.isPaid);
  const left = payment.total_installments - payment.paid_installments;
  return (
    <View className="gap-2">
      <ProgressBar ratio={payment.paid_installments / payment.total_installments} tone="bg-blue-600" />
      <View className="flex-row flex-wrap justify-between gap-x-3">
        <Text className="text-sm text-gray-600">
          {fillTemplate(t.installmentPosition, {
            n: String((occurrence.installmentIndex ?? 0) + 1),
            total: String(payment.total_installments),
          })}
        </Text>
        {left > 0 ? (
          <Text className="text-sm text-gray-600">
            {fillTemplate(t.installmentsLeft, {
              n: String(left),
              amount: formatMoneyTotals(sumByCurrency(open), t.numberLocale),
            })}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function SheetBody({
  target,
  subtitle,
  toggling,
  canManage,
  busy,
  setBusy,
  leave,
  onClose,
  onTogglePaid,
  onChanged,
  onEditSeries,
  onMoreOptions,
}: SheetActions & { target: SheetTarget; subtitle: string; toggling: boolean; canManage: boolean; busy: boolean; setBusy: (busy: boolean) => void; leave: (action: () => void) => void }) {
  const { t, lang } = useLang();
  const { api } = useAuth();
  const { occurrence: o, lines, payment } = target;
  const recurring = o.kind === "recurring";
  const initialDate = toIsoDate(o.dueDate);

  // A reminder with no amount yet opens on the amount, the one thing it is waiting for.
  const [step, setStep] = useState<"view" | "edit" | "delete">(o.amount == null && canManage ? "edit" : "view");
  const initialAmount = o.amount == null ? "" : o.amount.toLocaleString(t.numberLocale, { maximumFractionDigits: 2 });
  const [amount, setAmount] = useState(initialAmount);
  const [date, setDate] = useState(initialDate);
  const unsaved = step === "edit" && (amount !== initialAmount || date !== initialDate);
  const [scope, setScope] = useState<"one" | "forward">("one");
  const [error, setError] = useState<string | null>(null);

  async function send(request: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await request();
      setBusy(false);
      onClose();
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.updateFailed);
      setBusy(false);
    }
  }

  const amounts = quickEditAmounts({ occurrence: o, payment, text: amount, initialText: initialAmount, moved: date !== initialDate });

  function save() {
    if (!amounts) {
      setError(t.amountPositive);
      return;
    }
    const { url, body } = decideEditSubmit({
      occurrence: o,
      payment,
      reset: false,
      scope,
      date,
      initialDate,
      amounts,
    });
    void send(() => api.put(url, body));
  }

  // The short form holds one amount; an occurrence paid in several currencies needs the full one.
  const editOne = () => (lines.length > 1 ? leave(() => onMoreOptions(o)) : setStep("edit"));

  // What was typed goes along to the full form.
  const draft = unsaved ? { date, amount: amount === initialAmount ? undefined : amount, scope } : undefined;
  const paidButton = (tone?: "outline") => (
    <PrimaryButton
      label={o.isPaid ? t.markAsUnpaid : t.markAsPaid}
      tone={tone}
      disabled={toggling || busy || unsaved}
      onPress={() => {
        onClose();
        onTogglePaid(o);
      }}
    />
  );

  // The sheet stays open, so the payment can be marked as paid on the way back.
  const bank = bankById(o.bank);
  const bankButton = bank ? (
    <PrimaryButton
      label={fillTemplate(t.openBankApp, { bank: bank.name })}
      tone="outline"
      disabled={busy}
      onPress={() => {
        setError(null);
        openBank(bank).catch(() => setError(t.bankOpenFailed));
      }}
    />
  ) : null;

  return (
    <>
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-1">
          <Text className="text-xl font-semibold text-gray-900">{o.name}</Text>
          <Text className="text-sm text-gray-600">{`${formatDayLong(o.dueDate, lang)}, ${subtitle}`}</Text>
        </View>
        <View className="-mr-2.5 -mt-2">
          <IconButton icon="close" label={t.close} onPress={() => !busy && onClose()} />
        </View>
      </View>

      {error ? <ErrorBanner message={error} /> : null}

      {step === "view" ? (
        <>
          <Text className="text-[32px] font-bold leading-[38px] text-gray-900" adjustsFontSizeToFit numberOfLines={1}>
            {o.amount == null ? t.noAmountYet : formatMoneyTotals(sumByCurrency(lines), t.numberLocale)}
          </Text>
          {payment ? <PlanProgress occurrence={o} payment={payment} /> : null}
          {bankButton}
          {canManage ? (
            <>
              {paidButton()}
              <View>
                <ActionRow title={recurring ? t.editThisMonth : t.editThisInstallment} hint={t.editThisHint} onPress={editOne} />
                <ActionRow
                  title={t.editSeries}
                  hint={recurring ? t.editSeriesHintRecurring : t.editSeriesHint}
                  onPress={() => leave(() => onEditSeries(o))}
                />
                <ActionRow title={t.deleteSeries} danger onPress={() => setStep("delete")} />
              </View>
            </>
          ) : null}
        </>
      ) : null}

      {step === "edit" ? (
        <>
          <TextField label={t.thisMonthAmount} value={amount} onChangeText={setAmount} placeholder="0,00" numeric large />
          <DateField
            label={t.installmentDate}
            value={date}
            onChange={setDate}
            formatValue={(value) => formatDayLong(fromIsoDate(value), lang)}
          />
          {canApplyForward(o, date, initialDate, amounts) ? (
            <RadioGroup
              label={amountGoesForward(o, amounts) ? t.editScopeLabelAmount : t.editScopeLabel}
              value={scope}
              options={[
                { value: "one", label: t.scopeThisOnly },
                { value: "forward", label: recurring ? t.scopeForwardRecurring : t.scopeForwardInstallment },
              ]}
              onChange={(next) => setScope(next as "one" | "forward")}
            />
          ) : null}
          <PrimaryButton label={busy ? t.saving : t.save} onPress={save} busy={busy} />
          {o.amount == null ? paidButton("outline") : null}
          {o.amount == null ? bankButton : null}
          <View>
            <ActionRow title={t.moreEditOptions} onPress={() => leave(() => onMoreOptions(o, draft))} />
            {o.amount == null ? (
              <>
                <ActionRow title={t.editSeries} hint={t.editSeriesHintRecurring} onPress={() => leave(() => onEditSeries(o))} />
                <ActionRow title={t.deleteSeries} danger onPress={() => setStep("delete")} />
              </>
            ) : null}
          </View>
        </>
      ) : null}

      {step === "delete" ? (
        <>
          <Text className="text-base leading-6 text-gray-900">{t.deleteSeriesConfirm}</Text>
          <View className="flex-row gap-2.5">
            <View className="flex-1">
              <PrimaryButton label={t.cancel} tone="outline" disabled={busy} onPress={() => setStep(o.amount == null ? "edit" : "view")} />
            </View>
            <View className="flex-1">
              <PrimaryButton
                label={t.deleteSeries}
                tone="danger"
                busy={busy}
                onPress={() => void send(() => api.del(`/api/${recurring ? "recurring" : "payments"}/${o.sourceId}`))}
              />
            </View>
          </View>
        </>
      ) : null}
    </>
  );
}

// Everything that can be done with one payment. `target` is null while closed; the last one stays
// on screen until the sheet has faded out.
export function PaymentSheet({
  target,
  subtitle,
  toggling,
  canManage,
  next,
  ...actions
}: SheetActions & {
  target: SheetTarget | null;
  subtitle: string;
  toggling: boolean; // a paid tick is still being saved
  canManage: boolean; // someone else's payment is only shown
  next: { go: () => void } | null; // a tapped reminder opens another screen, which this sheet would cover
}) {
  const { t } = useLang();
  const [shown, setShown] = useState<{ target: SheetTarget; subtitle: string; canManage: boolean; opened: number; open: boolean } | null>(null);
  // The same payment under a new target is still the same opening, so what was typed stays.
  const sameOpening = !!target && !!shown?.open && occurrenceKey(target.occurrence) === occurrenceKey(shown.target.occurrence);
  if (target && (target !== shown?.target || !shown.open)) {
    setShown({ target, subtitle, canManage, opened: (shown?.opened ?? 0) + (sameOpening ? 0 : 1), open: true });
  }
  if (!target && shown?.open) setShown({ ...shown, open: false });

  // iOS cannot present the next screen while this one is still leaving, so there the action waits.
  const [busy, setBusy] = useState(false);
  const pending = useRef<(() => void) | null>(null);
  const onScreen = useRef(false);
  function leave(action: () => void) {
    if (busy) return;
    const wait = Platform.OS === "ios" && onScreen.current;
    if (wait) pending.current = action;
    actions.onClose();
    if (!wait) action();
  }

  const taken = useRef<typeof next>(null);
  const held = useRef<typeof next>(null);
  useEffect(() => {
    if (target) onScreen.current = true;
    if (!next || next === taken.current) return;
    // The result of a running save has to be seen first: a good one closes the sheet, a failed one
    // stays until the person closes it.
    if (busy) held.current = next;
    if (busy || (target && held.current === next)) return;
    taken.current = next;
    leave(next.go);
  });

  return (
    <BottomSheet
      visible={target !== null}
      locked={busy}
      closeLabel={t.close}
      onClose={actions.onClose}
      onDismissed={() => {
        onScreen.current = false;
        const action = pending.current;
        pending.current = null;
        action?.();
      }}>
      {shown ? <SheetBody key={shown.opened} target={shown.target} subtitle={shown.subtitle} toggling={toggling} canManage={shown.canManage} busy={busy} setBusy={setBusy} leave={leave} {...actions} /> : null}
    </BottomSheet>
  );
}
