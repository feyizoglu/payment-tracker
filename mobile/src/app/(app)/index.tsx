import type { EditDraft } from "@ptracker/shared/amount-lines";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import type { Occurrence, Payment, RecurringPayment, Team } from "@ptracker/shared/types";
import { useLang } from "@ptracker/shared/i18n";
import { getOccurrencesForMonth } from "@ptracker/shared/payments";
import { TabScreen } from "@/components/tab-screen";
import { useAuth } from "@/lib/auth-context";
import { shownCalendarDay } from "@/lib/calendar";
import { toIsoDate } from "@/lib/dates";
import { occurrenceEditRoute, seriesEditRoute } from "@/lib/occurrence-edit";
import { savingKey } from "@/lib/occurrences";
import { planMarkPaid, planUndoPaid, withPaidState, type ListEdit, type MarkPaidPlan } from "@ptracker/shared/mark-paid";
import { filterByTeam, summarizePaid } from "@ptracker/shared/month-view";
import { canManage } from "@ptracker/shared/teams";
import { fillTemplate } from "@ptracker/shared/word-game";
import { buildPeople } from "@/lib/people";
import { refreshWidget } from "@/lib/widget-refresh";
import { MonthHeader } from "@/components/month-header";
import { MonthList } from "@/components/month-list";
import { PaymentSheet, type SheetTarget } from "@/components/payment-sheet";
import { PaymentsCalendar } from "@/components/payments-calendar";
import { ErrorBanner } from "@/components/ui/error-banner";
import { PaidSummary } from "@/components/ui/paid-summary";
import { Pills } from "@/components/ui/pills";
import { UndoToast } from "@/components/ui/undo-toast";
import { ViewToggle, type PaymentsView } from "@/components/view-toggle";

const TOAST_MS = 6000;

export default function Payments() {
  const { t } = useLang();
  const { api, user } = useAuth();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [recurrings, setRecurrings] = useState<RecurringPayment[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tickError, setTickError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const now = new Date();
  const [cursor, setCursor] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const { year, month } = cursor; // month is 0-indexed
  const [view, setView] = useState<PaymentsView>("list");
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [busyKeys, setBusyKeys] = useState<string[]>([]);
  const inFlight = useRef(new Set<string>());
  // An answer from before another load or a stored tick is out of date.
  const loadId = useRef(0);
  const storedTicks = useRef(0);
  const [filter, setFilter] = useState("all");
  const [sheet, setSheet] = useState<SheetTarget | null>(null);
  const [toast, setToast] = useState<{ text: string; key: string; undo: MarkPaidPlan } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  // Set by a tapped reminder notification ("yyyy-MM").
  const { month: monthParam, tap, sourceId, period, dueDate } = useLocalSearchParams<{
    month?: string;
    tap?: string;
    sourceId?: string; // the one payment it asks to fill in, as are the next two
    period?: string;
    dueDate?: string;
  }>();
  useEffect(() => {
    const match = monthParam?.match(/^(\d{4})-(\d{2})$/);
    if (!match) return;
    setSelectedDay(null);
    setCursor({ year: Number(match[1]), month: Number(match[2]) - 1 });
  }, [monthParam, tap]);
  const [next, setNext] = useState<{ go: () => void } | null>(null);
  useEffect(() => {
    if (!sourceId || !period || !dueDate) return;
    // Cleared, or coming back to this tab would open the form again.
    router.setParams({ sourceId: undefined, period: undefined, dueDate: undefined });
    setNext({ go: () => router.push(occurrenceEditRoute({ kind: "recurring", sourceId, period }, dueDate)) });
  }, [sourceId, period, dueDate, tap]);

  const load = useCallback(async () => {
    const id = ++loadId.current;
    setError(null);
    try {
      let lists: [Payment[], RecurringPayment[], Team[] | null];
      let ticksBefore: number;
      do {
        ticksBefore = storedTicks.current;
        lists = await Promise.all([
          api.get<Payment[]>("/api/payments?filter=all"),
          api.get<RecurringPayment[]>("/api/recurring?filter=all"),
          // A failure here keeps the known teams and must not hide the payments.
          api.get<Team[]>("/api/teams").catch(() => null),
        ]);
        if (id !== loadId.current) return;
      } while (ticksBefore !== storedTicks.current);
      const [p, r, tm] = lists;
      setPayments(p);
      setRecurrings(r);
      if (tm) setTeams(tm);
      refreshWidget();
    } catch (e) {
      if (id === loadId.current) setError(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setReady(true);
    }
  }, [api]);

  const showToast = useCallback((next: typeof toast) => {
    clearTimeout(toastTimer.current);
    setToast(next);
    if (next) toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
  }, []);

  // An undo holds the counts from before; after any other change it would put back too much.
  const reload = useCallback(() => {
    showToast(null);
    setTickError(null);
    return load();
  }, [load, showToast]);

  // Reloads on mount and every time a form modal closes and this tab regains focus,
  // which is how edits made in those modals show up here. Mark-paid edits the lists
  // in place instead (see onTogglePaid).
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  }, [reload]);

  const people = useMemo(() => buildPeople(teams, user), [teams, user]);

  // A team the user has left cannot stay the filter, or the month would look empty.
  const activeFilter = filter === "personal" || teams.some((team) => team.id === filter) ? filter : "all";
  const occurrencesOf = useCallback(
    (y: number, m: number) => filterByTeam(getOccurrencesForMonth(payments, recurrings, y, m), activeFilter),
    [payments, recurrings, activeFilter]
  );
  const occurrences = useMemo(() => occurrencesOf(year, month), [occurrencesOf, year, month]);

  const shiftMonth = useCallback((delta: number) => {
    setSelectedDay(null);
    // new Date(y, m + delta, 1) normalizes the year rollover; the updater stays
    // pure (no nested setState), safe under StrictMode / concurrent re-renders.
    setCursor((c) => {
      const d = new Date(c.year, c.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }, []);

  const selectDay = useCallback((day: Date) => {
    setSelectedDay(day);
    setCursor({ year: day.getFullYear(), month: day.getMonth() });
  }, []);

  const applyEdit = useCallback((edit: ListEdit) => {
    if (edit.payments) setPayments(edit.payments);
    if (edit.recurrings) setRecurrings(edit.recurrings);
  }, []);

  // Resolves to whether the server took the change.
  const runPlan = useCallback(
    async (key: string, plan: MarkPaidPlan) => {
      inFlight.current.add(key);
      setBusyKeys([...inFlight.current]);
      setTickError(null);
      applyEdit(plan.optimistic);
      try {
        const req = plan.request;
        const reply = req.method === "PATCH" ? await api.patch(req.url, req.body) : await api.put(req.url, req.body);
        storedTicks.current++;
        applyEdit(plan.confirmed(reply));
        refreshWidget();
        return true;
      } catch (e) {
        applyEdit(plan.rollback);
        setTickError(e instanceof Error ? e.message : t.updateFailed);
        await load();
        return false;
      } finally {
        inFlight.current.delete(key);
        setBusyKeys([...inFlight.current]);
      }
    },
    [api, load, applyEdit, t.updateFailed]
  );

  const onTogglePaid = useCallback(
    async (o: Occurrence) => {
      const key = savingKey(o);
      if (inFlight.current.has(key)) return;
      const undo = planUndoPaid(o, payments);
      showToast(null);
      // Undo is offered once the change is stored, so the two requests cannot cross.
      if (await runPlan(key, planMarkPaid(o))) {
        showToast({ key, undo, text: fillTemplate(o.isPaid ? t.toastUnpaid : t.toastPaid, { name: o.name }) });
      }
    },
    [payments, runPlan, showToast, t.toastPaid, t.toastUnpaid]
  );

  const onUndo = useCallback(() => {
    if (!toast) return;
    showToast(null);
    void runPlan(toast.key, toast.undo);
  }, [toast, runPlan, showToast]);

  const onOpen = useCallback(
    (o: Occurrence) => {
      const lines = occurrences.filter(
        (x) => x.kind === o.kind && x.sourceId === o.sourceId && x.installmentIndex === o.installmentIndex && x.period === o.period
      );
      setSheet({ occurrence: o, lines, payment: payments.find((p) => p.id === o.sourceId) });
    },
    [occurrences, payments]
  );
  const sheetTarget = useMemo(() => sheet && withPaidState(sheet, payments, recurrings), [sheet, payments, recurrings]);
  const closeSheet = useCallback(() => setSheet(null), []);

  const onMoreOptions = useCallback((o: Occurrence, draft?: EditDraft) => {
    router.push(occurrenceEditRoute(o, toIsoDate(o.dueDate), draft));
  }, []);

  const onEditSeries = useCallback((o: Occurrence) => {
    router.push(seriesEditRoute(o));
  }, []);

  const sheetSubtitle = useMemo(() => {
    if (!sheet) return "";
    const { team_id, user_id } = sheet.occurrence;
    const place = teams.find((team) => team.id === team_id)?.name ?? t.personal;
    const owner = user_id === user?.id ? t.you : people[user_id]?.name;
    return owner ? `${place}, ${owner}` : place;
  }, [sheet, teams, people, user?.id, t.personal, t.you]);

  // A new payment defaults to the day the calendar shows as chosen, tapped or not, and to the
  // team the list is filtered by.
  const onAdd = useCallback(() => {
    const day = view === "calendar" ? shownCalendarDay(selectedDay, year, month, new Date()) : selectedDay;
    const team = teams.find((candidate) => candidate.id === activeFilter);
    router.push({ pathname: "/payment-form", params: { ...(day ? { date: toIsoDate(day) } : {}), ...(team ? { team: team.id, teamName: team.name } : {}) } });
  }, [selectedDay, view, year, month, activeFilter, teams]);

  if (!ready) {
    return (
      <TabScreen className="items-center justify-center bg-surface">
        <ActivityIndicator />
      </TabScreen>
    );
  }

  return (
    <TabScreen>
      <MonthHeader
        year={year}
        month={month}
        onPrev={() => shiftMonth(-1)}
        onNext={() => shiftMonth(1)}
        onAdd={onAdd}
        onOpenGames={() => router.push("/games")}
        onOpenWords={() => router.push("/words")}
      />
      <ScrollView
        className="flex-1 bg-gray-50"
        contentContainerClassName="gap-4 p-4 pb-24"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
        {tickError || error ? <ErrorBanner message={(tickError ?? error)!} retryLabel={t.tryAgain} onRetry={reload} /> : null}
        <PaidSummary label={t.remaining} summary={summarizePaid(occurrences)} />
        <View className="flex-row items-center gap-3">
          <View className="flex-1">
            {teams.length > 0 ? (
              <Pills
                value={activeFilter}
                options={[
                  { value: "all", label: t.all },
                  { value: "personal", label: t.personal },
                  ...teams.map((team) => ({ value: team.id, label: team.name })),
                ]}
                onChange={setFilter}
              />
            ) : null}
          </View>
          <ViewToggle view={view} onChange={setView} />
        </View>
        {view === "list" ? (
          <MonthList
            year={year}
            month={month}
            occurrences={occurrences}
            people={people}
            meId={user?.id}
            busyKeys={busyKeys}
            teams={teams}
            onTogglePaid={onTogglePaid}
            onOpen={onOpen}
          />
        ) : (
          <PaymentsCalendar
            year={year}
            month={month}
            occurrencesOf={occurrencesOf}
            people={people}
            meId={user?.id}
            selectedDay={selectedDay}
            onSelectDay={selectDay}
            onShiftMonth={shiftMonth}
            busyKeys={busyKeys}
            teams={teams}
            onTogglePaid={onTogglePaid}
            onOpen={onOpen}
          />
        )}
      </ScrollView>
      {toast ? <UndoToast text={toast.text} undoLabel={t.undo} onUndo={onUndo} /> : null}
      <PaymentSheet
        target={sheetTarget}
        subtitle={sheetSubtitle}
        toggling={busyKeys.length > 0}
        canManage={sheet !== null && canManage(sheet.occurrence, user?.id, teams)}
        next={next}
        onClose={closeSheet}
        onTogglePaid={onTogglePaid}
        onChanged={reload}
        onEditSeries={onEditSeries}
        onMoreOptions={onMoreOptions}
      />
    </TabScreen>
  );
}
