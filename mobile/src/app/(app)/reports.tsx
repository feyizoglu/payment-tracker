import { useLang } from "@ptracker/shared/i18n";
import { formatMoneyTotals } from "@ptracker/shared/money";
import { summarizePaid } from "@ptracker/shared/month-view";
import { endOfDay, rangeReport, sumByCurrency } from "@ptracker/shared/reports";
import type { Payment, RecurringPayment } from "@ptracker/shared/types";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from "react-native";

import { ReportRow } from "@/components/report-row";
import { TabScreen } from "@/components/tab-screen";
import { DateField } from "@/components/ui/date-field";
import { ErrorBanner } from "@/components/ui/error-banner";
import { PaidSummary } from "@/components/ui/paid-summary";
import { Pills } from "@/components/ui/pills";
import { ScreenHeader } from "@/components/ui/screen-header";
import { useAuth } from "@/lib/auth-context";
import { formatDayMedium, formatMonthYear } from "@/lib/calendar";
import { fromIsoDate } from "@/lib/dates";
import { groupOccurrencesByMonth, occurrenceKey } from "@/lib/occurrences";
import { presetOf, presetRanges, type PresetId } from "@/lib/report-view";

export default function Reports() {
  const { t, lang } = useLang();
  const { api } = useAuth();

  const [payments, setPayments] = useState<Payment[]>([]);
  const [recurrings, setRecurrings] = useState<RecurringPayment[]>([]);
  const [ready, setReady] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState(() => presetRanges(new Date()).month);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [paymentList, recurringList] = await Promise.all([
        api.get<Payment[]>("/api/payments?filter=all"),
        api.get<RecurringPayment[]>("/api/recurring?filter=all"),
      ]);
      setPayments(paymentList ?? []);
      setRecurrings(recurringList ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setReady(true);
    }
  }, [api, t.loadFailed]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const { occurrences } = useMemo(
    () => rangeReport(payments, recurrings, fromIsoDate(range.start), endOfDay(fromIsoDate(range.end))),
    [payments, recurrings, range.start, range.end]
  );

  if (!ready) {
    return (
      <TabScreen className="items-center justify-center bg-surface">
        <ActivityIndicator />
      </TabScreen>
    );
  }

  return (
    <TabScreen>
      <ScreenHeader title={t.tabReports} />
      <ScrollView
        className="flex-1 bg-gray-50"
        contentContainerClassName="gap-4 p-4"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
        {error ? <ErrorBanner message={error} retryLabel={t.tryAgain} onRetry={load} /> : null}

        <Pills
          fill
          value={presetOf(range, new Date())}
          options={[
            { value: "month", label: t.presetMonth },
            { value: "days", label: t.presetDays },
            { value: "quarter", label: t.presetQuarter },
          ]}
          onChange={(next) => setRange(presetRanges(new Date())[next as PresetId])}
        />

        {/* On iOS the calendar opens under its field and needs the full width. */}
        <View className="gap-2.5 android:flex-row">
          <View className="android:flex-1">
            <DateField
              label={t.startDate}
              value={range.start}
              onChange={(start) => setRange((prev) => ({ ...prev, start }))}
              formatValue={(value) => formatDayMedium(fromIsoDate(value), lang)}
            />
          </View>
          <View className="android:flex-1">
            <DateField
              label={t.endDate}
              value={range.end}
              onChange={(end) => setRange((prev) => ({ ...prev, end }))}
              formatValue={(value) => formatDayMedium(fromIsoDate(value), lang)}
            />
          </View>
        </View>

        <PaidSummary label={t.remainingInRange} summary={summarizePaid(occurrences)} showMissing />

        {occurrences.length === 0 ? (
          <Text className="py-6 text-center text-[15px] text-gray-600">{t.noPaymentsRange}</Text>
        ) : null}
        {groupOccurrencesByMonth(occurrences).map((group) => (
          <View key={group.key} className="overflow-hidden rounded-[14px] border border-gray-200 bg-surface">
            <View className="flex-row items-baseline justify-between gap-3 px-4 pb-2.5 pt-3">
              <Text className="text-[15px] font-semibold text-gray-900">{formatMonthYear(group.year, group.month, lang)}</Text>
              <Text className="shrink text-right text-[13px] text-gray-600">
                {formatMoneyTotals(sumByCurrency(group.items), t.numberLocale)}
              </Text>
            </View>
            {group.items.map((occurrence, index) => (
              // Two amount lines in one currency share an occurrence key.
              <ReportRow key={`${occurrenceKey(occurrence)}-${index}`} occurrence={occurrence} />
            ))}
          </View>
        ))}
      </ScrollView>
    </TabScreen>
  );
}
