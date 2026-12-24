"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight, List, Plus } from "lucide-react";
import { WIDE } from "@/components/AppNav";
import DateRangeReport from "@/components/DateRangeReport";
import PaymentForm from "@/components/PaymentForm";
import PayUntil from "@/components/PayUntil";
import SiteHeader from "@/components/SiteHeader";
import TeamsDialog from "@/components/TeamsDialog";
import AmountLinesDialog from "@/components/payments/AmountLinesDialog";
import MonthCalendar from "@/components/payments/MonthCalendar";
import MonthList from "@/components/payments/MonthList";
import PaymentDialog, { type DialogTarget } from "@/components/payments/PaymentDialog";
import { EditPaymentDialog, EditRecurringDialog } from "@/components/payments/SeriesDialog";
import SeriesList from "@/components/payments/SeriesList";
import ErrorBanner from "@/components/ui/ErrorBanner";
import PaidSummary from "@/components/ui/PaidSummary";
import Pills from "@/components/ui/Pills";
import Segmented from "@/components/ui/Segmented";
import UndoToast from "@/components/ui/UndoToast";
import { button, toolSize } from "@/components/ui/styles";
import type { EditDraft } from "@/lib/amount-lines";
import { formatMonthYear, shownCalendarDay } from "@/lib/calendar";
import { toIsoDate } from "@/lib/dates";
import { useLang } from "@/lib/i18n";
import { planMarkPaid, planUndoPaid, withPaidState, type ListEdit, type MarkPaidPlan } from "@/lib/mark-paid";
import { parseMonthParam } from "@/lib/month-param";
import { filterByTeam, summarizePaid } from "@/lib/month-view";
import { savingKey } from "@/lib/occurrences";
import { getOccurrencesForMonth } from "@/lib/payments";
import { buildPeople } from "@/lib/people";
import { canManage, myColorFromTeams } from "@/lib/teams";
import { fillTemplate } from "@/lib/word-game";
import type { Occurrence, Payment, RecurringPayment, Team } from "@/types";

const TOAST_MS = 6000;

function LoadingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <Dashboard />
    </Suspense>
  );
}

type Open =
  | { kind: "add" | "reports" | "teams" }
  | { kind: "payment"; target: DialogTarget }
  | { kind: "series"; occurrence: Occurrence }
  | { kind: "amounts"; occurrence: Occurrence; draft?: EditDraft };

function Dashboard() {
  const { data: session, status } = useSession();
  const { lang, t } = useLang();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [recurrings, setRecurrings] = useState<RecurringPayment[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tickError, setTickError] = useState<string | null>(null);
  const [cursor, setCursor] = useState(() => {
    const start = parseMonthParam(searchParams.get("month")) ?? new Date();
    return { year: start.getFullYear(), month: start.getMonth() };
  });
  const { year, month } = cursor; // month is 0-indexed
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [view, setView] = useState<"list" | "calendar">("list"); // narrow screens only; wide ones show both
  const [allSeries, setAllSeries] = useState(false);
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState<Open | null>(null);
  const [pickedColor, setPickedColor] = useState<string | null>(null);
  const [busyKeys, setBusyKeys] = useState<string[]>([]);
  const inFlight = useRef(new Set<string>());
  // An answer from before another load or a stored tick is out of date.
  const loadId = useRef(0);
  const storedTicks = useRef(0);
  const [toast, setToast] = useState<{ text: string; key: string; undo: MarkPaidPlan } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const me = session?.user as { id?: string; name?: string | null; email?: string | null } | undefined;
  const meId = me?.id;
  const meName = me?.name ?? null;
  const meEmail = me?.email ?? "";

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/");
  }, [status, router]);

  const loadPayments = useCallback(async () => {
    const id = ++loadId.current;
    let lists: unknown[];
    let ticksBefore: number;
    do {
      ticksBefore = storedTicks.current;
      lists = await Promise.all(
        ["/api/payments?filter=all", "/api/recurring?filter=all"].map((url) =>
          fetch(url)
            .then((res) => (res.ok ? res.json() : null))
            .catch(() => null)
        )
      );
      if (id !== loadId.current) return;
    } while (ticksBefore !== storedTicks.current);
    const [nextPayments, nextRecurrings] = lists as [Payment[] | null, RecurringPayment[] | null];
    if (nextPayments) setPayments(nextPayments);
    if (nextRecurrings) setRecurrings(nextRecurrings);
    setError(nextPayments && nextRecurrings ? null : t.loadFailed);
    setReady(true);
  }, [t.loadFailed]);

  // Teams name the rows and decide what may be changed; a failure here keeps the known ones and must
  // not hide the payments.
  const loadTeams = useCallback(async () => {
    const res = await fetch("/api/teams").catch(() => null);
    if (res?.ok) setTeams(await res.json());
  }, []);

  useEffect(() => {
    if (status !== "authenticated") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the fetches set state after their responses arrive, not during the effect
    void loadPayments();
    void loadTeams();
  }, [status, loadPayments, loadTeams]);

  const applyEdit = useCallback((edit: ListEdit) => {
    if (edit.payments) setPayments(edit.payments);
    if (edit.recurrings) setRecurrings(edit.recurrings);
  }, []);

  const showToast = useCallback((next: typeof toast) => {
    clearTimeout(toastTimer.current);
    setToast(next);
    if (next) toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
  }, []);

  // An undo holds the counts from before; after any other change it would put back too much.
  const reload = useCallback(() => {
    showToast(null);
    setTickError(null);
    return loadPayments();
  }, [loadPayments, showToast]);

  // Resolves to whether the server took the change.
  const runPlan = useCallback(
    async (key: string, plan: MarkPaidPlan) => {
      inFlight.current.add(key);
      setBusyKeys([...inFlight.current]);
      setTickError(null);
      applyEdit(plan.optimistic);
      const { url, method, body } = plan.request;
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).catch(() => null);
      if (res?.ok) {
        const reply = await res.json().catch(() => null);
        storedTicks.current++;
        applyEdit(plan.confirmed(reply));
      } else {
        applyEdit(plan.rollback);
        setTickError(t.updateFailed);
        await loadPayments();
      }
      inFlight.current.delete(key);
      setBusyKeys([...inFlight.current]);
      return !!res?.ok;
    },
    [applyEdit, loadPayments, t.updateFailed]
  );

  const togglePaid = useCallback(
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

  const myColor = pickedColor ?? myColorFromTeams(teams, meId);
  const people = useMemo(() => {
    const all = buildPeople(teams, meId ? { id: meId, name: meName, email: meEmail } : null);
    if (meId && myColor) all[meId] = { ...all[meId], color: myColor };
    return all;
  }, [teams, meId, meName, meEmail, myColor]);

  // A team the user has left cannot stay the filter, or the month would look empty.
  const activeFilter = filter === "personal" || teams.some((team) => team.id === filter) ? filter : "all";
  const shownPayments = useMemo(() => filterByTeam(payments, activeFilter), [payments, activeFilter]);
  const shownRecurrings = useMemo(() => filterByTeam(recurrings, activeFilter), [recurrings, activeFilter]);
  const occurrences = useMemo(
    () => getOccurrencesForMonth(shownPayments, shownRecurrings, year, month),
    [shownPayments, shownRecurrings, year, month]
  );
  const close = useCallback(() => setOpen(null), []);

  if (status === "loading" || status === "unauthenticated") return <LoadingScreen />;

  const day = shownCalendarDay(selectedDay, year, month, new Date());
  const shiftMonth = (delta: number) => {
    setSelectedDay(null);
    setCursor((c) => {
      const next = new Date(c.year, c.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };
  const selectDay = (next: Date) => {
    setSelectedDay(next);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });
  };
  // A new payment starts on the calendar's day while the calendar is on the screen, else on the tapped day or today.
  const newPaymentDay = () => {
    const calendarShown = !allSeries && (view === "calendar" || window.matchMedia(WIDE).matches);
    return calendarShown ? day : (selectedDay ?? new Date());
  };
  const openPayment = (o: Occurrence) => {
    const lines = occurrences.filter(
      (x) => x.kind === o.kind && x.sourceId === o.sourceId && x.installmentIndex === o.installmentIndex && x.period === o.period
    );
    setOpen({ kind: "payment", target: { occurrence: o, lines, payment: payments.find((p) => p.id === o.sourceId) } });
  };
  const placeOf = (o: Occurrence) => {
    const place = teams.find((team) => team.id === o.team_id)?.name ?? t.personal;
    const owner = o.user_id === meId ? t.you : people[o.user_id]?.name;
    return owner ? `${place}, ${owner}` : place;
  };
  const seriesOccurrence = open?.kind === "series" ? open.occurrence : null;
  const series = seriesOccurrence?.sourceId;
  const seriesPayment = series ? payments.find((p) => p.id === series) : undefined;
  const seriesRecurring = series ? recurrings.find((r) => r.id === series) : undefined;
  const monthButton = "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-gray-700 transition hover:bg-gray-100";

  const filters = (
    <Pills
      value={activeFilter}
      options={[
        { value: "all", label: t.all },
        { value: "personal", label: t.personal },
        ...teams.map((team) => ({ value: team.id, label: team.name })),
      ]}
      onChange={setFilter}
    />
  );

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <SiteHeader active="dashboard" onTeams={() => setOpen({ kind: "teams" })} />

      <main className="mx-auto flex max-w-[1120px] flex-col gap-5 px-4 pb-24 pt-4 sm:px-6 lg:gap-6 lg:pt-7">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          {allSeries ? (
            <button
              type="button"
              onClick={() => setAllSeries(false)}
              className="-ml-2 flex h-11 items-center gap-1 rounded-xl pl-1 pr-3 text-[15px] font-medium text-gray-700 transition hover:bg-gray-100"
            >
              <ChevronLeft className="h-5 w-5" />
              {t.backToMonth}
            </button>
          ) : (
            <div className="-ml-2.5 flex flex-1 items-center gap-1 lg:flex-none">
              <button type="button" aria-label={t.previousMonth} onClick={() => shiftMonth(-1)} className={monthButton}>
                <ChevronLeft className="h-6 w-6" />
              </button>
              <h1 className="min-w-36 text-center text-lg font-semibold lg:min-w-44 lg:text-2xl">{formatMonthYear(year, month, lang)}</h1>
              <button type="button" aria-label={t.nextMonth} onClick={() => shiftMonth(1)} className={monthButton}>
                <ChevronRight className="h-6 w-6" />
              </button>
            </div>
          )}
          <div className="hidden flex-1 lg:block">{filters}</div>
          <button
            type="button"
            aria-label={t.addPayment}
            onClick={() => setOpen({ kind: "add" })}
            className={`${button.primary} ml-auto h-11 w-11 text-[15px] lg:order-last lg:ml-0 lg:w-auto lg:px-4`}
          >
            <Plus className="h-5 w-5" />
            <span className="hidden lg:inline">{t.addPayment}</span>
          </button>
          <div className="flex w-full gap-2.5 lg:w-auto">
            {allSeries ? null : (
              <button type="button" onClick={() => setAllSeries(true)} className={`${button.outline} ${toolSize} flex-1 lg:flex-none`}>
                {t.allSeries}
              </button>
            )}
            <button type="button" onClick={() => setOpen({ kind: "reports" })} className={`${button.outline} ${toolSize} flex-1 lg:flex-none`}>
              {t.tabReports}
            </button>
          </div>
        </div>

        {tickError || error ? <ErrorBanner message={(tickError ?? error)!} retryLabel={t.tryAgain} onRetry={() => void reload()} /> : null}

        {!ready ? null : allSeries ? (
          <>
            <h1 className="text-2xl font-semibold">{t.allSeries}</h1>
            <div className="lg:hidden">{filters}</div>
            <SeriesList
              payments={shownPayments}
              recurrings={shownRecurrings}
              teams={teams}
              people={people}
              meId={meId}
              busyKeys={busyKeys}
              onTogglePaid={togglePaid}
              onChanged={() => void reload()}
            />
          </>
        ) : (
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-8">
            <div className="flex min-w-0 flex-1 flex-col gap-5">
              <PaidSummary label={t.remaining} summary={summarizePaid(occurrences)} />
              <div className="flex items-start gap-3 lg:hidden">
                <div className="flex-1">{filters}</div>
                <Segmented
                  label={t.menu}
                  value={view}
                  options={[
                    { value: "list", name: t.viewList, content: <List className="h-5 w-5" /> },
                    { value: "calendar", name: t.viewCalendar, content: <CalendarDays className="h-5 w-5" /> },
                  ]}
                  onChange={(next) => setView(next as typeof view)}
                />
              </div>
              <div className={view === "list" ? "" : "hidden lg:block"}>
                <MonthList
                  year={year}
                  month={month}
                  occurrences={occurrences}
                  people={people}
                  meId={meId}
                  busyKeys={busyKeys}
                  teams={teams}
                  onTogglePaid={togglePaid}
                  onOpen={openPayment}
                />
              </div>
            </div>
            <div className={`flex-col gap-5 lg:flex lg:w-80 lg:shrink-0 ${view === "calendar" ? "flex" : "hidden"}`}>
              <MonthCalendar year={year} month={month} occurrences={occurrences} day={day} onSelectDay={selectDay} onOpen={openPayment} />
              <PayUntil payments={shownPayments} recurrings={shownRecurrings} />
            </div>
          </div>
        )}
      </main>

      {toast ? (
        <UndoToast
          text={toast.text}
          undoLabel={t.undo}
          onUndo={() => {
            showToast(null);
            void runPlan(toast.key, toast.undo);
          }}
        />
      ) : null}

      {open?.kind === "add" ? (
        <PaymentForm
          teams={teams}
          currentUserId={meId}
          defaultTeamId={activeFilter === "all" || activeFilter === "personal" ? "" : activeFilter}
          defaultDate={toIsoDate(newPaymentDay())}
          onClose={close}
          onCreated={() => void reload()}
        />
      ) : null}
      {open?.kind === "reports" ? (
        <DateRangeReport payments={shownPayments} recurrings={shownRecurrings} people={people} meId={meId} onClose={close} />
      ) : null}
      {open?.kind === "teams" ? (
        <TeamsDialog teams={teams} currentUserColor={myColor} onClose={close} onCreated={() => void loadTeams()} onColorChanged={setPickedColor} />
      ) : null}
      {open?.kind === "payment" ? (
        <PaymentDialog
          target={withPaidState(open.target, payments, recurrings)}
          place={placeOf(open.target.occurrence)}
          toggling={busyKeys.length > 0}
          canManage={canManage(open.target.occurrence, meId, teams)}
          onClose={close}
          onTogglePaid={togglePaid}
          onChanged={() => void reload()}
          onEditSeries={(occurrence) => setOpen({ kind: "series", occurrence })}
          onMoreOptions={(occurrence, draft) => setOpen({ kind: "amounts", occurrence, draft })}
        />
      ) : null}
      {open?.kind === "amounts" ? (
        <AmountLinesDialog
          occurrence={open.occurrence}
          payments={payments}
          recurrings={recurrings}
          draft={open.draft}
          onClose={close}
          onSaved={() => void reload()}
        />
      ) : null}
      {seriesPayment ? <EditPaymentDialog payment={seriesPayment} onClose={close} onSaved={() => void reload()} /> : null}
      {seriesRecurring ? <EditRecurringDialog recurring={seriesRecurring} period={seriesOccurrence?.period} onClose={close} onSaved={() => void reload()} /> : null}
    </div>
  );
}
