import { bankOptions } from "@ptracker/shared/banks";
import { useLang } from "@ptracker/shared/i18n";
import { formatMoney } from "@ptracker/shared/money";
import { ALLOWED_CURRENCIES, getCurrencySymbol } from "@ptracker/shared/payments";
import type { Team } from "@ptracker/shared/types";
import { fillTemplate } from "@ptracker/shared/word-game";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { DateField } from "@/components/ui/date-field";
import { Field, inputBoxClass } from "@/components/ui/field";
import { FormScreen } from "@/components/ui/form-screen";
import { MonthField } from "@/components/ui/month-field";
import { Pills } from "@/components/ui/pills";
import { SegmentedToggle } from "@/components/ui/segmented-toggle";
import { SelectField, type SelectOption } from "@/components/ui/select-field";
import { TextField } from "@/components/ui/text-field";
import { useAuth } from "@/lib/auth-context";
import { formatDayLong, formatMonthYear } from "@/lib/calendar";
import { dayOfIsoDate, fromIsoDate, parseIsoMonth, toIsoDate } from "@/lib/dates";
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
  type PaymentFormState,
} from "@/lib/payment-form";

const currencyOptions: SelectOption[] = ALLOWED_CURRENCIES.map((c) => ({
  value: c,
  label: `${getCurrencySymbol(c)} ${c}`,
}));

const QUICK_COUNTS = ["1", "3", "6", "9", "12"];

export default function PaymentFormScreen() {
  const { t, lang } = useLang();
  const { api, user } = useAuth();
  const params = useLocalSearchParams<{ date?: string; team?: string; teamName?: string }>();

  const [form, setForm] = useState<PaymentFormState>(() =>
    emptyPaymentForm({ startDate: params.date || toIsoDate(new Date()), teamId: params.team ?? "" })
  );
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Teams are optional context: if the request fails the form still works for the team it was
  // opened for or as a personal payment, so the failure does not block the screen.
  useEffect(() => {
    let cancelled = false;
    api
      .get<Team[]>("/api/teams")
      .then((list) => {
        if (cancelled) return;
        setTeams(list ?? []);
        setForm((prev) => (list?.some((team) => team.id === prev.teamId) ? prev : { ...prev, teamId: "", targetUserId: "" }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [api]);

  function set<K extends keyof PaymentFormState>(field: K, value: PaymentFormState[K]) {
    // Changing the team invalidates the member selection made under the old team.
    setForm((prev) => ({ ...prev, [field]: value, ...(field === "teamId" ? { targetUserId: "" } : {}) }));
  }

  const members = useMemo(
    () => assignableMembers(teams ?? [], form.teamId, user?.id),
    [teams, form.teamId, user?.id]
  );

  // Until the list is here, the team the form was opened for is the only one known.
  const teamOptions = (teams ?? (params.team ? [{ id: params.team, name: params.teamName ?? "" }] : [])).map((team) => ({
    value: team.id,
    label: team.name,
  }));

  const isRecurring = form.entryKind === "recurring";

  async function submit() {
    const problem = validatePaymentForm(form, {
      fillRequired: t.fillRequired,
      amountPositive: t.amountPositive,
      installmentsRange: t.installmentsRange,
    });
    if (problem) {
      setError(problem);
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const { url, body } = paymentFormToRequest(form);
      await api.post(url, body);
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setBusy(false);
    }
  }

  const byTotal = form.inputMode === "total";
  const amountField = byTotal ? "totalAmount" : "installmentAmount";
  const missing = missingStep(form, {
    needName: t.needName,
    needAmount: t.needAmount,
    installmentsRange: t.installmentsRange,
  });

  // The plan in words, updated while typing, so a wrong count or amount shows before saving.
  const count = installmentCount(form);
  const each = computedInstallment(form);
  const amount = formatMoney(each, form.currency, t.numberLocale);
  const lastMonth = lastInstallmentMonth(form);
  const endMonth = parseIsoMonth(form.endMonth);
  const monthly = monthlyAmount(form);
  const planMain = isRecurring
    ? fillTemplate(monthly ? t.planDayAmount : t.planDay, {
        day: String(dayOfIsoDate(form.startDate)),
        amount: formatMoney(monthly ?? 0, form.currency, t.numberLocale),
      })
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

  return (
    <FormScreen
      title={t.addPaymentTitle}
      submitLabel={busy ? t.adding : (missing ?? t.addPayment)}
      cancelLabel={t.cancel}
      onSubmit={submit}
      busy={busy}
      disabled={missing !== null}
      error={error}
      footer={
        <View className="flex-row flex-wrap items-baseline justify-between gap-x-3">
          <Text className="text-[17px] font-semibold text-gray-900">{planMain}</Text>
          {planEnd ? <Text className="text-sm text-gray-600">{planEnd}</Text> : null}
        </View>
      }>
      <SegmentedToggle
        value={form.entryKind}
        options={[
          { value: "installment", label: t.installmentType },
          { value: "recurring", label: t.recurringType },
        ]}
        onChange={(next) => set("entryKind", next as PaymentFormState["entryKind"])}
      />

      <TextField
        label={t.paymentName}
        value={form.name}
        onChangeText={(next) => set("name", next)}
        placeholder={t.paymentNamePlaceholder}
      />

      {isRecurring ? (
        <>
          <Field label={t.monthlyAmountOptional}>
            <View className="flex-row items-center gap-2">
              <View className="flex-1">
                <TextField
                  accessibilityLabel={t.monthlyAmountOptional}
                  value={form.monthlyAmount}
                  onChangeText={(next) => set("monthlyAmount", next)}
                  placeholder="0,00"
                  numeric
                  large
                />
              </View>
              <View className="w-28">
                <SelectField value={form.currency} options={currencyOptions} onChange={(next) => set("currency", next)} large />
              </View>
            </View>
            <Text className="text-xs text-gray-600">{t.recurringAmountHint}</Text>
          </Field>
          <MonthField
            label={t.endMonthOptional}
            value={form.endMonth}
            onChange={(next) => set("endMonth", next)}
            clearLabel={t.noEndDate}
          />
        </>
      ) : (
        <>
          <View className="gap-1.5">
            <View className="flex-row items-center justify-between">
              <Text className="text-sm font-medium text-gray-700">{byTotal ? t.totalAmount : t.perInstallmentAmount}</Text>
              <Pressable
                accessibilityRole="button"
                hitSlop={12}
                onPress={() => set("inputMode", byTotal ? "installment" : "total")}>
                <Text className="text-sm font-semibold text-blue-700">
                  {byTotal ? t.enterInstallmentInstead : t.enterTotalInstead}
                </Text>
              </Pressable>
            </View>
            <View className="flex-row items-center gap-2">
              <View className="flex-1">
                <TextField
                  accessibilityLabel={byTotal ? t.totalAmount : t.perInstallmentAmount}
                  value={form[amountField]}
                  onChangeText={(next) => set(amountField, next)}
                  placeholder="0,00"
                  numeric
                  large
                />
              </View>
              <View className="w-28">
                <SelectField
                  value={form.currency}
                  options={currencyOptions}
                  onChange={(next) => set("currency", next)}
                  large
                />
              </View>
            </View>
          </View>

          <Field label={t.numberOfInstallments}>
            <View className="flex-row gap-1.5">
              {QUICK_COUNTS.map((n) => {
                const active = form.totalInstallments === n;
                return (
                  <Pressable
                    key={n}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => set("totalInstallments", n)}
                    className={`h-12 flex-1 items-center justify-center rounded-[10px] border ${
                      active ? "border-brand bg-brand" : "border-gray-300 bg-surface"
                    }`}>
                    <Text className={`text-base font-semibold ${active ? "text-white" : "text-gray-700"}`}>{n}</Text>
                  </Pressable>
                );
              })}
              <TextInput
                className={`${inputBoxClass} w-[76px] text-center text-base`}
                accessibilityLabel={t.numberOfInstallments}
                value={form.totalInstallments}
                onChangeText={(next) => set("totalInstallments", next)}
                keyboardType="number-pad"
                maxLength={3}
              />
            </View>
          </Field>
        </>
      )}

      <DateField
        label={t.firstPaymentDate}
        value={form.startDate}
        onChange={(next) => set("startDate", next)}
        formatValue={(value) => formatDayLong(fromIsoDate(value), lang)}
      />

      <SelectField label={t.bankOptional} value={form.bank} options={bankOptions(t.noBank)} onChange={(next) => set("bank", next)} />

      {teamOptions.length > 0 ? (
        <Field label={t.addWhere}>
          <Pills
            value={form.teamId}
            options={[{ value: "", label: t.personalOption }, ...teamOptions]}
            onChange={(next) => set("teamId", next)}
          />
        </Field>
      ) : null}

      {members.length > 0 ? (
        <Field label={t.addForWhom}>
          <Pills
            value={form.targetUserId}
            options={[{ value: "", label: t.myself }, ...members.map((m) => ({ value: m.userId, label: m.name }))]}
            onChange={(next) => set("targetUserId", next)}
          />
        </Field>
      ) : null}
    </FormScreen>
  );
}
