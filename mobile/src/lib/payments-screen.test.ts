import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRequire } from "node:module";
import { act, createElement } from "react";
import type { Occurrence, Payment, RecurringPayment } from "@ptracker/shared/types";
import type { EditDraft } from "@ptracker/shared/amount-lines";

const state = vi.hoisted(() => ({
  texts: [] as unknown[],
  params: {} as Record<string, string | undefined>,
  header: null as null | { year: number; month: number; onNext: () => void; onAdd: () => void },
  toggleView: (_v: string) => undefined as void,
  pills: null as null | { value: string; options: { value: string; label: string }[]; onChange: (v: string) => void },
  toast: null as null | { text: string; onUndo: () => void },
  retry: null as null | (() => void),
  sheet: null as null | {
    target: null | { occurrence: Occurrence; lines: Occurrence[]; payment?: Payment };
    subtitle: string;
    toggling: boolean;
    canManage: boolean;
    next: null | { go: () => void };
    onClose: () => void;
    onChanged: () => void;
    onMoreOptions: (o: Occurrence, draft?: EditDraft) => void;
    onEditSeries: (o: Occurrence) => void;
  },
  calendar: null as null | { selectedDay: Date | null; onSelectDay: (d: Date) => void; onShiftMonth: (delta: number) => void },
  list: null as null | {
    occurrences: Occurrence[];
    busyKeys: string[];
    onTogglePaid: (o: Occurrence) => Promise<void>;
    onOpen: (o: Occurrence) => void;
  },
  auth: {
    api: { get: async () => [] as unknown[], patch: async () => undefined, put: async () => undefined },
    user: { id: "u1", email: "a@b.c", name: "A" },
  },
}));

vi.mock("react-native", async () => {
  const { Fragment, createElement: h } = await import("react");
  const pass = ({ children }: { children?: unknown }) => h(Fragment, null, children as never);
  return {
    ActivityIndicator: () => null,
    Pressable: ({ children, onPress }: { children?: unknown; onPress?: () => void }) => {
      state.retry = onPress ?? null;
      return h(Fragment, null, children as never);
    },
    RefreshControl: () => null,
    ScrollView: pass,
    Text: ({ children }: { children?: unknown }) => {
      state.texts.push(children);
      return null;
    },
    View: pass,
  };
});
vi.mock("expo-router", async () => {
  const { useEffect } = await import("react");
  return {
    router: { push: vi.fn(), setParams: (next: Record<string, undefined>) => (state.params = { ...state.params, ...next }) },
    useFocusEffect: (cb: () => void) => useEffect(() => cb(), [cb]),
    useLocalSearchParams: () => state.params,
  };
});
vi.mock("@ptracker/shared/i18n", () => ({
  useLang: () => ({
    t: {
      updateFailed: "Update failed",
      toastPaid: "{name} paid",
      toastUnpaid: "{name} unpaid",
      personal: "Personal",
      all: "All",
      you: "You",
    },
  }),
}));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => state.auth }));
vi.mock("@/lib/widget-refresh", () => ({ refreshWidget: vi.fn() }));
vi.mock("@/components/tab-screen", async () => {
  const { Fragment, createElement: h } = await import("react");
  return { TabScreen: ({ children }: { children?: unknown }) => h(Fragment, null, children as never) };
});
vi.mock("@/components/view-toggle", () => ({
  ViewToggle: ({ onChange }: { onChange: (v: string) => void }) => {
    state.toggleView = onChange;
    return null;
  },
}));
vi.mock("@/components/ui/paid-summary", () => ({ PaidSummary: () => null }));
vi.mock("@/components/ui/pills", () => ({
  Pills: (props: NonNullable<typeof state.pills>) => {
    state.pills = props;
    return null;
  },
}));
vi.mock("@/components/ui/undo-toast", () => ({
  UndoToast: (props: NonNullable<typeof state.toast>) => {
    state.toast = props;
    return null;
  },
}));
vi.mock("@/components/payment-sheet", () => ({
  PaymentSheet: (props: NonNullable<typeof state.sheet>) => {
    state.sheet = props;
    return null;
  },
}));
vi.mock("@/components/month-header", () => ({
  MonthHeader: (props: NonNullable<typeof state.header>) => {
    state.header = props;
    return null;
  },
}));
vi.mock("@/components/month-list", () => ({
  MonthList: (props: NonNullable<typeof state.list>) => {
    state.list = props;
    return null;
  },
}));
vi.mock("@/components/payments-calendar", () => ({
  PaymentsCalendar: (props: NonNullable<typeof state.calendar>) => {
    state.calendar = props;
    return null;
  },
}));

import Payments from "@/app/(app)/index";
import { savingKey } from "@/lib/occurrences";
import { refreshWidget } from "@/lib/widget-refresh";

interface Root {
  render(node: unknown): void;
  unmount(): void;
}
const { createRoot } = createRequire(import.meta.url)("react-dom/client") as {
  createRoot: (container: unknown) => Root;
};

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;

function container() {
  const listeners = { addEventListener: () => undefined, removeEventListener: () => undefined };
  return { nodeType: 1, nodeName: "DIV", tagName: "DIV", ownerDocument: { nodeType: 9, ...listeners }, ...listeners };
}

async function flush() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  });
}

async function render() {
  if (!root) root = createRoot(container());
  await act(async () => root?.render(createElement(Payments)));
  await flush();
}

function header() {
  if (!state.header) throw new Error("MonthHeader not rendered");
  return state.header;
}

function calendar() {
  if (!state.calendar) throw new Error("PaymentsCalendar not rendered");
  return state.calendar;
}

async function browseAwayAndSelectDay() {
  await act(async () => state.toggleView("calendar"));
  await act(async () => header().onNext());
  await act(async () => calendar().onSelectDay(new Date(2026, 3, 5)));
}

beforeEach(() => {
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
  state.params = { month: "2026-03", tap: "n1" };
  state.header = null;
  state.calendar = null;
  state.list = null;
  state.pills = null;
  state.toast = null;
  state.sheet = null;
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.unstubAllGlobals();
});

describe("Payments month/tap effect", () => {
  it("opens on the month a tapped reminder names", async () => {
    await render();
    expect({ year: header().year, month: header().month }).toEqual({ year: 2026, month: 2 });
  });

  it("moves the cursor back to the month on a second tap for the same month", async () => {
    await render();
    await browseAwayAndSelectDay();
    expect(header().month).toBe(3);
    state.params = { month: "2026-03", tap: "n2" };
    await render();
    expect({ year: header().year, month: header().month }).toEqual({ year: 2026, month: 2 });
  });

  it("clears the selected day on a second tap for the same month", async () => {
    await render();
    await browseAwayAndSelectDay();
    expect(calendar().selectedDay).not.toBeNull();
    state.params = { month: "2026-03", tap: "n2" };
    await render();
    expect(calendar().selectedDay).toBeNull();
  });

  it("leaves the browsed month alone when the params are unchanged", async () => {
    await render();
    await browseAwayAndSelectDay();
    state.params = { month: "2026-03", tap: "n1" };
    await render();
    expect(header().month).toBe(3);
  });
});

describe("Payments reminder that asks for one payment's date and amount", () => {
  const edit = { sourceId: "r-1", period: "2026-03-01", dueDate: "2026-03-20" };

  it("hands the edit form to the sheet, which may still cover this screen, and does so once", async () => {
    const { router } = await import("expo-router");
    vi.mocked(router.push).mockClear();
    state.params = { month: "2026-03", tap: "n1", ...edit };
    await render();
    expect(header().month).toBe(2);
    expect(router.push).not.toHaveBeenCalled();
    const { next } = state.sheet!;
    next!.go();
    expect(router.push).toHaveBeenCalledWith({ pathname: "/occurrence-edit", params: { kind: "recurring", installmentIndex: "", ...edit } });
    // The params are gone, so opening the tab again does not open the form again.
    expect(state.params).toEqual({ month: "2026-03", tap: "n1" });
    await render();
    expect(state.sheet!.next).toBe(next);
  });

  it("asks again for the same payment on a second tap", async () => {
    state.params = { month: "2026-03", tap: "n1", ...edit };
    await render();
    const first = state.sheet!.next;
    state.params = { month: "2026-03", tap: "n2", ...edit };
    await render();
    expect(state.sheet!.next).not.toBe(first);
  });

  it("asks for nothing when the reminder is about a month", async () => {
    await render();
    expect(state.sheet!.next).toBeNull();
  });
});

describe("Payments load", () => {
  beforeEach(() => {
    vi.mocked(refreshWidget).mockClear();
  });

  it("redraws the home screen widget after the payments load", async () => {
    await render();
    expect(refreshWidget).toHaveBeenCalled();
  });

  it("leaves the widget alone when the payments fail to load", async () => {
    const get = state.auth.api.get;
    state.auth.api.get = async () => {
      throw new Error("boom");
    };
    try {
      await render();
      expect(refreshWidget).not.toHaveBeenCalled();
    } finally {
      state.auth.api.get = get;
    }
  });
});

describe("Payments mark paid", () => {
  const loan: Payment = {
    id: "p-1",
    team_id: null,
    user_id: "u1",
    name: "Loan",
    amount: 100,
    currency: "TRY",
    start_date: "2026-01-15",
    day_of_month: 15,
    total_installments: 12,
    paid_installments: 2,
    created_at: "",
  };
  const original = { ...state.auth.api };
  const get = vi.fn(async (url: string) => (url === "/api/payments?filter=all" ? [loan] : []));
  const paymentFetches = () => get.mock.calls.filter(([url]) => url === "/api/payments?filter=all").length;

  function list() {
    if (!state.list) throw new Error("MonthList not rendered");
    return state.list;
  }

  const march = () => list().occurrences.find((o) => o.sourceId === "p-1")!;

  beforeEach(() => {
    get.mockClear();
    vi.mocked(refreshWidget).mockClear();
    Object.assign(state.auth.api, { get });
  });

  afterEach(() => {
    Object.assign(state.auth.api, original);
  });

  it("shows the tick before the request resolves and keeps the server's count without refetching", async () => {
    let resolve: (v: unknown) => void = () => undefined;
    const patch = vi.fn(() => new Promise((r) => (resolve = r)));
    Object.assign(state.auth.api, { patch });
    await render();
    expect(march().isPaid).toBe(false);

    let pending: Promise<void> = Promise.resolve();
    await act(async () => {
      pending = list().onTogglePaid(march());
    });
    expect(patch).toHaveBeenCalledWith("/api/payments/p-1", { paid_installments: 3 });
    expect(march().isPaid).toBe(true);

    await act(async () => {
      resolve({ ...loan, paid_installments: 5 });
      await pending;
    });
    await act(async () => header().onNext());
    expect(list().occurrences.find((o) => o.sourceId === "p-1")).toMatchObject({ installmentIndex: 3, isPaid: true });
    expect(refreshWidget).toHaveBeenCalledTimes(2);
    expect(paymentFetches()).toBe(1);
  });

  it("ignores a second change to a payment until the first is stored", async () => {
    let resolve: (v: unknown) => void = () => undefined;
    const patch = vi.fn(() => new Promise((r) => (resolve = r)));
    Object.assign(state.auth.api, { patch });
    await render();

    let first: Promise<void> = Promise.resolve();
    await act(async () => {
      first = list().onTogglePaid(march());
    });
    expect(state.sheet?.toggling).toBe(true);
    await act(async () => {
      await list().onTogglePaid(march());
    });
    expect(patch).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolve({ ...loan, paid_installments: 3 });
      await first;
    });
    expect(state.sheet?.toggling).toBe(false);
    await act(async () => {
      const second = list().onTogglePaid(march());
      resolve({ ...loan, paid_installments: 2 });
      await second;
    });
    expect(patch).toHaveBeenCalledTimes(2);
  });

  it("keeps a payment busy until its own change is stored, and holds the rest of its plan", async () => {
    const other = { ...loan, id: "p-2" };
    get.mockImplementation(async (url: string) => (url === "/api/payments?filter=all" ? [loan, other] : []));
    const finish: Record<string, (v: unknown) => void> = {};
    const patch = vi.fn((url: string) => new Promise((r) => (finish[url] = r)));
    Object.assign(state.auth.api, { patch });
    await render();
    const second = () => list().occurrences.find((o) => o.sourceId === "p-2")!;
    let changes: Promise<void>[] = [];
    await act(async () => {
      changes = [list().onTogglePaid(march()), list().onTogglePaid(second())];
    });
    await act(async () => {
      finish["/api/payments/p-1"]({ ...loan, paid_installments: 3 });
      await changes[0];
    });
    expect(list().busyKeys).toEqual([savingKey(second())]);
    await act(async () => header().onNext());
    await act(async () => list().onTogglePaid(second()));
    expect(patch).toHaveBeenCalledTimes(2);
    await act(async () => {
      finish["/api/payments/p-2"]({ ...other, paid_installments: 3 });
      await changes[1];
    });
    expect(list().busyKeys).toEqual([]);
    get.mockImplementation(async (url: string) => (url === "/api/payments?filter=all" ? [loan] : []));
  });

  it("takes the undo away once the lists are loaded again", async () => {
    Object.assign(state.auth.api, { patch: vi.fn(async () => ({ ...loan, paid_installments: 3 })) });
    await render();
    await act(async () => list().onTogglePaid(march()));
    expect(state.toast?.text).toBe("Loan paid");
    state.toast = null;
    await act(async () => state.sheet!.onChanged());
    await flush();
    expect(state.toast).toBeNull();
  });

  it("refetches and drops the tick when the request fails", async () => {
    const patch = vi.fn(async () => {
      throw new Error("offline");
    });
    Object.assign(state.auth.api, { patch });
    await render();

    await act(async () => {
      await list().onTogglePaid(march());
    });
    await flush();

    expect(paymentFetches()).toBe(2);
    expect(march().isPaid).toBe(false);
  });

  it("takes a refused tick back in the payment's open sheet too", async () => {
    let refuse: (e: Error) => void = () => undefined;
    Object.assign(state.auth.api, { patch: () => new Promise((_, reject) => (refuse = reject)) });
    await render();
    let pending: Promise<void> = Promise.resolve();
    await act(async () => {
      pending = list().onTogglePaid(march());
    });
    await act(async () => list().onOpen(march()));
    expect(state.sheet!.target).toMatchObject({ occurrence: { isPaid: true }, payment: { paid_installments: 3 } });
    await act(async () => {
      refuse(new Error("offline"));
      await pending;
    });
    await flush();
    expect(state.sheet!.target).toMatchObject({ occurrence: { isPaid: false }, payment: { paid_installments: 2 } });
  });

  it("takes the failure message away when the next tick goes through", async () => {
    const patch = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ ...loan, paid_installments: 3 });
    Object.assign(state.auth.api, { patch });
    await render();
    await act(async () => list().onTogglePaid(march()));
    await flush();
    expect(state.texts).toContain("offline");
    await act(async () => list().onTogglePaid(march()));
    state.texts = [];
    await render();
    expect(march().isPaid).toBe(true);
    expect(state.texts).not.toContain("offline");
  });

  it("does not let an older load take a stored tick back", async () => {
    Object.assign(state.auth.api, { patch: vi.fn(async () => ({ ...loan, paid_installments: 3 })) });
    await render();
    let answer: (v: Payment[]) => void = () => undefined;
    get.mockImplementationOnce(() => new Promise((r) => (answer = r as typeof answer)));
    await act(async () => {
      state.sheet!.onChanged();
    });
    await act(async () => list().onTogglePaid(march()));
    expect(march().isPaid).toBe(true);
    get.mockImplementationOnce(async () => [{ ...loan, paid_installments: 3 }]);
    await act(async () => answer([loan]));
    await flush();
    expect(march().isPaid).toBe(true);
    expect(paymentFetches()).toBe(3);
  });

  it("keeps the newer load's lists when an older load answers late", async () => {
    await render();
    get.mockClear();
    let answer: (v: Payment[]) => void = () => undefined;
    get.mockImplementationOnce(() => new Promise((r) => (answer = r as typeof answer)));
    await act(async () => {
      state.sheet!.onChanged();
    });
    get.mockImplementationOnce(async () => [{ ...loan, paid_installments: 3 }]);
    await act(async () => state.sheet!.onChanged());
    await flush();
    expect(march().isPaid).toBe(true);
    await act(async () => answer([loan]));
    await flush();
    expect(march().isPaid).toBe(true);
    expect(paymentFetches()).toBe(2);
  });

  it("takes the failure message away when the banner's retry loads again", async () => {
    const patch = vi.fn(async () => {
      throw new Error("offline");
    });
    Object.assign(state.auth.api, { patch });
    await render();
    await act(async () => {
      await list().onTogglePaid(march());
    });
    await flush();
    expect(state.texts).toContain("offline");
    state.texts = [];
    await act(async () => state.retry!());
    await flush();
    expect(state.texts).not.toContain("offline");
  });

  it("keeps the failure message on screen after the reload succeeds", async () => {
    const patch = vi.fn(async () => {
      throw new Error("Forbidden");
    });
    Object.assign(state.auth.api, { patch });
    await render();

    await act(async () => {
      await list().onTogglePaid(march());
    });
    state.texts = [];
    await render();

    expect(state.texts).toContain("Forbidden");
  });

  it("undoes the tick when the reload fails too", async () => {
    const patch = vi.fn(async () => {
      throw new Error("offline");
    });
    Object.assign(state.auth.api, { patch });
    await render();
    get.mockImplementation(async () => {
      throw new Error("offline");
    });

    await act(async () => {
      await list().onTogglePaid(march());
    });
    get.mockImplementation(async (url: string) => (url === "/api/payments?filter=all" ? [loan] : []));

    expect(march().isPaid).toBe(false);
  });

  it("puts a recurring occurrence's entry and shows it paid before the request resolves", async () => {
    const rent: RecurringPayment = {
      id: "r-1",
      team_id: null,
      user_id: "u1",
      name: "Rent",
      currency: "TRY",
      day_of_month: 1,
      start_month: "2026-01-01",
      end_month: null,
      created_at: "",
      entries: [],
    };
    const recurringGet = vi.fn(async (url: string) => (url === "/api/recurring?filter=all" ? [rent] : []));
    let resolve: (v: unknown) => void = () => undefined;
    const put = vi.fn(() => new Promise((r) => (resolve = r)));
    Object.assign(state.auth.api, { get: recurringGet, put });
    await render();
    const rentDue = () => list().occurrences.find((o) => o.sourceId === "r-1")!;
    expect(rentDue().isPaid).toBe(false);

    let pending: Promise<void> = Promise.resolve();
    await act(async () => {
      pending = list().onTogglePaid(rentDue());
    });
    expect(put).toHaveBeenCalledWith("/api/recurring/r-1/entry", { period: "2026-03-01", is_paid: true });
    expect(rentDue().isPaid).toBe(true);

    await act(async () => {
      resolve(null);
      await pending;
    });
  });

  it("shows the generic failure message when the request rejects with a non-Error", async () => {
    const patch = vi.fn(() => Promise.reject("nope"));
    Object.assign(state.auth.api, { patch });
    await render();

    await act(async () => {
      await list().onTogglePaid(march());
    });
    state.texts = [];
    await render();

    expect(state.texts).toContain("Update failed");
  });
});

describe("Payments undo", () => {
  const loan: Payment = {
    id: "p-1", team_id: null, user_id: "u1", name: "Loan", amount: 1200, currency: "TRY",
    start_date: "2026-01-15", day_of_month: 15, total_installments: 12, paid_installments: 0, created_at: "",
  };
  const original = { ...state.auth.api };
  const march = () => state.list!.occurrences.find((o) => o.sourceId === "p-1")!;

  afterEach(() => {
    Object.assign(state.auth.api, original);
  });

  it("offers undo once the change is stored and restores the count from before it", async () => {
    const patch = vi.fn(async (_url: string, body: { paid_installments: number }) => ({ ...loan, ...body }));
    Object.assign(state.auth.api, { get: async (url: string) => (url.startsWith("/api/payments") ? [loan] : []), patch });
    await render();
    await act(async () => {
      await state.list!.onTogglePaid(march());
    });
    // Ticking March (the third installment) also ticks January and February.
    expect(patch).toHaveBeenLastCalledWith("/api/payments/p-1", { paid_installments: 3 });
    expect(state.toast?.text).toBe("Loan paid");

    await act(async () => state.toast!.onUndo());
    await flush();
    expect(patch).toHaveBeenLastCalledWith("/api/payments/p-1", { paid_installments: 0 });
    expect(march().isPaid).toBe(false);
  });

  it("offers no undo when the change was refused", async () => {
    const patch = vi.fn(async () => {
      throw new Error("offline");
    });
    Object.assign(state.auth.api, { get: async (url: string) => (url.startsWith("/api/payments") ? [loan] : []), patch });
    await render();
    await act(async () => {
      await state.list!.onTogglePaid(march());
    });
    expect(state.toast).toBeNull();
  });
});

describe("Payments undo toast timeout", () => {
  const loan: Payment = {
    id: "p-1", team_id: null, user_id: "u1", name: "Loan", amount: 1200, currency: "TRY",
    start_date: "2026-01-15", day_of_month: 15, total_installments: 12, paid_installments: 0, created_at: "",
  };
  const rent: RecurringPayment = {
    id: "r-1", team_id: null, user_id: "u1", name: "Rent", currency: "TRY", day_of_month: 1,
    start_month: "2026-01-01", end_month: null, created_at: "", entries: [],
  };
  const original = { ...state.auth.api };
  const put = vi.fn(async () => null);
  const find = (id: string) => state.list!.occurrences.find((o) => o.sourceId === id)!;

  async function toastShown() {
    state.toast = null;
    await act(async () => root?.render(createElement(Payments)));
    return state.toast as null | { text: string };
  }

  beforeEach(() => {
    put.mockClear();
    Object.assign(state.auth.api, {
      get: async (url: string) =>
        url.startsWith("/api/payments") ? [loan] : url.startsWith("/api/recurring") ? [rent] : [],
      patch: async (_url: string, body: { paid_installments: number }) => ({ ...loan, ...body }),
      put,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.assign(state.auth.api, original);
  });

  it("hides the toast 6 seconds after a tick", async () => {
    await render();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await act(async () => {
      await state.list!.onTogglePaid(find("p-1"));
    });
    expect(state.toast?.text).toBe("Loan paid");
    act(() => vi.advanceTimersByTime(5999));
    expect((await toastShown())?.text).toBe("Loan paid");
    act(() => vi.advanceTimersByTime(1));
    expect(await toastShown()).toBeNull();
  });

  it("replaces the toast on a second tick and restarts its timer", async () => {
    await render();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await act(async () => {
      await state.list!.onTogglePaid(find("p-1"));
    });
    act(() => vi.advanceTimersByTime(3000));
    await act(async () => {
      await state.list!.onTogglePaid(find("r-1"));
    });
    expect(state.toast?.text).toBe("Rent paid");
    act(() => vi.advanceTimersByTime(3000));
    expect((await toastShown())?.text).toBe("Rent paid");
    await act(async () => state.toast!.onUndo());
    expect(put).toHaveBeenLastCalledWith("/api/recurring/r-1/entry", { period: "2026-03-01", is_paid: false });
  });
});

describe("Payments team filter and detail sheet", () => {
  const base = {
    user_id: "u1", amount: 1200, currency: "TRY", start_date: "2026-01-15", day_of_month: 15,
    total_installments: 12, paid_installments: 0, created_at: "",
  };
  const mine: Payment = { ...base, id: "p-1", name: "Mine", team_id: null };
  const home: Payment = {
    ...base, id: "p-2", name: "Home", team_id: "t-1",
    overrides: [{
      id: "o", payment_id: "p-2", installment_index: 2, due_date: null, amount: null, created_at: "",
      amounts: [{ currency: "TRY", amount: 50 }, { currency: "USD", amount: 5 }],
    }],
  };
  const team = { id: "t-1", name: "Ev", created_by: "u1", created_at: "", members: [] };
  const original = { ...state.auth.api };

  beforeEach(() => {
    const replies: Record<string, unknown[]> = { "/api/payments?filter=all": [mine, home], "/api/teams": [team] };
    Object.assign(state.auth.api, { get: async (url: string) => replies[url] ?? [] });
  });

  afterEach(() => {
    Object.assign(state.auth.api, original);
  });

  const names = () => [...new Set(state.list!.occurrences.map((o) => o.name))];

  it("shows everything, only personal, or one team's payments", async () => {
    await render();
    expect(state.pills!.options.map((o) => o.label)).toEqual(["All", "Personal", "Ev"]);
    expect(names()).toEqual(["Mine", "Home"]);
    await act(async () => state.pills!.onChange("personal"));
    expect(names()).toEqual(["Mine"]);
    await act(async () => state.pills!.onChange("t-1"));
    expect(names()).toEqual(["Home"]);
  });

  it("falls back to every payment when the chosen team is gone after a reload", async () => {
    await render();
    await act(async () => state.pills!.onChange("t-1"));
    expect(names()).toEqual(["Home"]);
    Object.assign(state.auth.api, { get: async (url: string) => (url === "/api/payments?filter=all" ? [mine, home] : []) });
    await act(async () => (state.sheet as unknown as { onChanged: () => Promise<void> }).onChanged());
    await flush();
    expect(names()).toEqual(["Mine", "Home"]);
  });

  it("shows the all pill when the chosen team is no longer listed", async () => {
    await render();
    await act(async () => state.pills!.onChange("t-1"));
    const other = { ...team, id: "t-2", name: "Is" };
    Object.assign(state.auth.api, {
      get: async (url: string) => (url === "/api/teams" ? [other] : url === "/api/payments?filter=all" ? [mine, home] : []),
    });
    await act(async () => (state.sheet as unknown as { onChanged: () => Promise<void> }).onChanged());
    await flush();
    expect(state.pills!.value).toBe("all");
    expect(names()).toEqual(["Mine", "Home"]);
  });

  it("opens a payment with every currency line it is paid in, its plan, team and owner", async () => {
    await render();
    const line = state.list!.occurrences.find((o) => o.name === "Home")!;
    await act(async () => state.list!.onOpen(line));
    expect(state.sheet!.target?.lines.map((o) => o.currency)).toEqual(["TRY", "USD"]);
    expect(state.sheet!.target?.payment?.id).toBe("p-2");
    expect(state.sheet!.subtitle).toBe("Ev, You");
    await act(async () => state.sheet!.onClose());
    expect(state.sheet!.target).toBeNull();
  });

  it("lets a person manage their own payment but not a teammate's, also as the owner of the team", async () => {
    const theirs: Payment = { ...base, id: "p-3", name: "Theirs", user_id: "u2", team_id: "t-1" };
    const shared = {
      ...team,
      members: [
        { team_id: "t-1", user_id: "u1", role: "owner" as const, joined_at: "" },
        { team_id: "t-1", user_id: "u2", role: "member" as const, joined_at: "" },
      ],
    };
    const replies: Record<string, unknown[]> = { "/api/payments?filter=all": [mine, theirs], "/api/teams": [shared] };
    Object.assign(state.auth.api, { get: async (url: string) => replies[url] ?? [] });
    await render();
    await act(async () => state.list!.onOpen(state.list!.occurrences.find((o) => o.name === "Theirs")!));
    expect(state.sheet!.target?.payment?.id).toBe("p-3");
    expect(state.sheet!.canManage).toBe(false);
    await act(async () => state.list!.onOpen(state.list!.occurrences.find((o) => o.name === "Mine")!));
    expect(state.sheet!.target?.payment?.id).toBe("p-1");
    expect(state.sheet!.canManage).toBe(true);
  });

  it("keeps the teams it knows when they do not load again", async () => {
    await render();
    expect(state.pills!.options.map((o) => o.label)).toContain(team.name);
    const get = state.auth.api.get;
    Object.assign(state.auth.api, {
      get: async (url?: string) => {
        if (url === "/api/teams") throw new Error("offline");
        return (get as (url?: string) => Promise<unknown[]>)(url);
      },
    });
    state.pills = null;
    await act(async () => state.sheet!.onChanged());
    await flush();
    expect(state.pills!.options.map((o) => o.label)).toContain(team.name);
  });

  it("adds a payment to the team the list is filtered by", async () => {
    const { router } = await import("expo-router");
    await render();
    await act(async () => state.pills!.onChange(team.id));
    header().onAdd();
    expect(router.push).toHaveBeenLastCalledWith({ pathname: "/payment-form", params: { team: team.id, teamName: team.name } });
    await act(async () => state.pills!.onChange("personal"));
    header().onAdd();
    expect(router.push).toHaveBeenLastCalledWith({ pathname: "/payment-form", params: {} });
  });

  it("sends the sheet's edits to the occurrence and series screens", async () => {
    const { router } = await import("expo-router");
    await render();
    const line = state.list!.occurrences.find((o) => o.name === "Mine")!;
    state.sheet!.onMoreOptions(line);
    expect(router.push).toHaveBeenLastCalledWith(expect.objectContaining({ pathname: "/occurrence-edit" }));
    state.sheet!.onEditSeries(line);
    expect(router.push).toHaveBeenLastCalledWith({ pathname: "/payment/[id]", params: { id: "p-1" } });
  });

  it("takes what was typed in the sheet to the occurrence screen", async () => {
    const { router } = await import("expo-router");
    await render();
    const line = state.list!.occurrences.find((o) => o.name === "Mine")!;
    state.sheet!.onMoreOptions(line, { date: "2026-12-12", amount: "90" });
    expect(router.push).toHaveBeenLastCalledWith(
      expect.objectContaining({
        pathname: "/occurrence-edit",
        params: expect.objectContaining({ date: "2026-12-12", amount: "90" }),
      })
    );
  });
});

describe("Payments calendar months", () => {
  const shown = () => ({ year: header().year, month: header().month, day: calendar().selectedDay });

  it("goes to the month of a tapped neighbouring day and keeps the day chosen", async () => {
    state.params = { month: "2026-12", tap: "n1" };
    await render();
    await act(async () => state.toggleView("calendar"));
    await act(async () => calendar().onSelectDay(new Date(2027, 0, 1)));
    expect(shown()).toEqual({ year: 2027, month: 0, day: new Date(2027, 0, 1) });
  });

  it("changes the month on a swipe and lets go of the chosen day", async () => {
    await render();
    await act(async () => state.toggleView("calendar"));
    await act(async () => calendar().onSelectDay(new Date(2026, 2, 9)));
    await act(async () => calendar().onShiftMonth(1));
    expect(shown()).toEqual({ year: 2026, month: 3, day: null });
  });
});

describe("Payments add", () => {
  it("starts on the day the calendar shows, even before one is tapped", async () => {
    const { router } = await import("expo-router");
    await render();
    header().onAdd();
    expect(router.push).toHaveBeenLastCalledWith({ pathname: "/payment-form", params: {} });
    await act(async () => state.toggleView("calendar"));
    header().onAdd();
    expect(router.push).toHaveBeenLastCalledWith({ pathname: "/payment-form", params: { date: "2026-03-01" } });
    await act(async () => calendar().onSelectDay(new Date(2026, 2, 9)));
    header().onAdd();
    expect(router.push).toHaveBeenLastCalledWith({ pathname: "/payment-form", params: { date: "2026-03-09" } });
  });
});

describe("Payments onOpenGames", () => {
  it("opens the games list from the month header", async () => {
    const { router } = await import("expo-router");
    await render();
    (header() as unknown as { onOpenGames: () => void }).onOpenGames();
    expect(router.push).toHaveBeenCalledWith("/games");
  });
});
