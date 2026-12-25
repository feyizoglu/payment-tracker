import { amountGoesForward, canApplyForward, decideEditSubmit } from "@ptracker/shared/edit-occurrence";
import { useLang } from "@ptracker/shared/i18n";
import { ALLOWED_CURRENCIES, getCurrencySymbol, getOccurrencesForMonth, recurringOccurrenceForMonth } from "@ptracker/shared/payments";
import type { Occurrence, Payment, RecurringPayment } from "@ptracker/shared/types";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text } from "react-native";

import { AmountLines } from "@/components/ui/amount-lines";
import { DateField } from "@/components/ui/date-field";
import { FormScreen } from "@/components/ui/form-screen";
import { RadioGroup } from "@/components/ui/radio-group";
import { type SelectOption } from "@/components/ui/select-field";
import { useAuth } from "@/lib/auth-context";
import { formatDayLong } from "@/lib/calendar";
import { fromIsoDate, toIsoDate } from "@/lib/dates";
import {
  findOccurrence,
  formAmounts,
  initialAmountLines,
  parseOccurrenceRef,
  withDraft,
  type AmountLine,
} from "@/lib/occurrence-edit";

const currencyOptions: SelectOption[] = ALLOWED_CURRENCIES.map((c) => ({
  value: c,
  label: `${getCurrencySymbol(c)} ${c}`,
}));

export default function OccurrenceEditScreen() {
  const { t, lang } = useLang();
  const { api } = useAuth();
  const params = useLocalSearchParams<{
    kind?: string;
    sourceId?: string;
    installmentIndex?: string;
    period?: string;
    dueDate?: string; // 'yyyy-MM-dd' — the month to look for an instalment in; a reminder goes by `period`
    date?: string; // typed in the short form, as are the next two
    amount?: string;
    scope?: string;
  }>();

  const [occurrence, setOccurrence] = useState<Occurrence | null>(null);
  const [initialDate, setInitialDate] = useState("");
  const [date, setDate] = useState("");
  const [lines, setLines] = useState<AmountLine[]>([]);
  const [initial, setInitial] = useState<{ payment?: Payment; lines: AmountLine[] }>({ lines: [] });
  const [scope, setScope] = useState<"one" | "forward">(params.scope === "forward" ? "forward" : "one");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The occurrence is rebuilt from the series rather than passed through the route:
  // it is derived data (getOccurrencesForMonth applies overrides and day changes), so
  // re-deriving it keeps the screen honest about what is actually stored.
  useEffect(() => {
    let cancelled = false;
    const ref = parseOccurrenceRef(params);
    const anchor = params.dueDate ? fromIsoDate(params.dueDate) : null;

    if (!ref || !anchor) {
      setError(t.loadFailed);
      setLoading(false);
      return;
    }

    Promise.all([
      api.get<Payment[]>("/api/payments?filter=all"),
      api.get<RecurringPayment[]>("/api/recurring?filter=all"),
    ])
      .then(([payments, recurrings]) => {
        if (cancelled) return;
        // A reminder is found by its own month: its date may have moved to another one since a
        // notification named it.
        const [year, month] = (ref.period ?? "").split("-").map(Number);
        const candidates =
          ref.kind === "recurring"
            ? (recurrings ?? []).flatMap((r) => recurringOccurrenceForMonth(r, year, month - 1) ?? [])
            : getOccurrencesForMonth(payments ?? [], [], anchor.getFullYear(), anchor.getMonth());
        const found = findOccurrence(candidates, ref);
        if (!found) {
          setError(t.loadFailed);
          return;
        }
        const iso = toIsoDate(found.dueDate);
        setOccurrence(found);
        setInitialDate(iso);
        setDate(params.date ?? iso);
        const filled = initialAmountLines(found, payments ?? [], recurrings ?? []);
        setLines(withDraft(filled, { date: params.date ?? iso, amount: params.amount }));
        setInitial({ payment: payments?.find((p) => p.id === found.sourceId), lines: filled });
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : t.loadFailed);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // Route params are stable for the life of the screen; re-running on every render
    // of the params object would refetch endlessly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, params.kind, params.sourceId, params.installmentIndex, params.period, params.dueDate]);

  const isRecurring = occurrence?.kind === "recurring";
  const typed = occurrence && formAmounts({ occurrence, payment: initial.payment, lines, initialLines: initial.lines });
  const showScope = !!occurrence && canApplyForward(occurrence, date, initialDate, typed);

  async function submit(reset: boolean) {
    if (!occurrence) return;

    const amounts = reset ? [] : typed;
    if (amounts === null) {
      setError(t.amountPositive);
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const { url, body } = decideEditSubmit({ occurrence, payment: initial.payment, reset, scope, date, initialDate, amounts });
      await api.put(url, body);
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.loadFailed);
      setBusy(false);
    }
  }

  return (
    <FormScreen
      title={isRecurring ? t.editReminder : t.editInstallment}
      submitLabel={busy ? t.saving : t.save}
      cancelLabel={t.cancel}
      onSubmit={() => submit(false)}
      busy={busy}
      loading={loading}
      error={error}
      footer={
        occurrence ? (
          <Pressable className={`py-2 ${busy ? "opacity-50" : ""}`} disabled={busy} onPress={() => submit(true)}>
            <Text className="text-center text-sm text-gray-500">
              {isRecurring ? t.resetDay : t.resetToDefault}
            </Text>
          </Pressable>
        ) : null
      }>
      {occurrence ? (
        <>
          <Text className="text-base font-semibold text-gray-900">{occurrence.name}</Text>

          <DateField
            label={t.installmentDate}
            value={date}
            onChange={setDate}
            formatValue={(value) => formatDayLong(fromIsoDate(value), lang)}
          />

          <AmountLines
            label={t.amounts}
            lines={lines}
            currencyOptions={currencyOptions}
            onChange={setLines}
            addLabel={t.addCurrency}
          />

          {showScope ? (
            <RadioGroup
              label={amountGoesForward(occurrence, typed) ? t.editScopeLabelAmount : t.editScopeLabel}
              value={scope}
              options={[
                { value: "one", label: t.scopeThisOnly },
                { value: "forward", label: isRecurring ? t.scopeForwardRecurring : t.scopeForwardInstallment },
              ]}
              onChange={(next) => setScope(next as "one" | "forward")}
            />
          ) : null}
        </>
      ) : null}
    </FormScreen>
  );
}
