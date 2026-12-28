import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRequire } from "node:module";
import { act, createElement, type ReactNode } from "react";
import type { Occurrence } from "@ptracker/shared/types";

interface Rec {
  type: "View" | "Text" | "Pressable";
  props: Record<string, unknown>;
}

interface Pager {
  heightOf: (year: number, month: number) => number;
  renderMonth: (year: number, month: number) => ReactNode;
  onShiftMonth: (delta: number) => void;
}

const rendered = vi.hoisted(() => ({ pager: null as Pager | null, records: [] as Rec[], rows: [] as [string, boolean][], manage: [] as [string, boolean][] }));

vi.mock("react-native", async () => {
  const { Fragment, createElement: h } = await import("react");
  const host =
    (type: Rec["type"], renderChildren: boolean) =>
    (props: Record<string, unknown>) => {
      rendered.records.push({ type, props });
      return renderChildren ? h(Fragment, null, props.children as never) : null;
    };
  return { View: host("View", true), Pressable: host("Pressable", true), Text: host("Text", false) };
});
vi.mock("@ptracker/shared/i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ptracker/shared/i18n")>()),
  useLang: () => ({ t: { noPaymentsThisDay: "none", you: "You", paymentsOnDay: "{day}, {n} payments", paymentsOnDayOne: "{day}, 1 payment" }, lang: "en" }),
}));
vi.mock("@/components/month-pager", () => ({
  MonthPager: (props: Pager & { year: number; month: number }) => {
    rendered.pager = props;
    return props.renderMonth(props.year, props.month);
  },
}));
vi.mock("@/components/occurrence-row", () => ({
  OccurrenceRow: ({ occurrence, busy, canManage }: { occurrence: Occurrence; busy: boolean; canManage: boolean }) => {
    rendered.rows.push([occurrence.name, busy]);
    rendered.manage.push([occurrence.name, canManage]);
    return null;
  },
}));

import { PaymentsCalendar } from "@/components/payments-calendar";
import { savingKey } from "@/lib/occurrences";
import type { People } from "./people";

interface Root {
  render(node: unknown): void;
  unmount(): void;
}
const { createRoot } = createRequire(import.meta.url)("react-dom/client") as {
  createRoot: (container: unknown) => Root;
};

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Cell {
  date: Date;
  views: Record<string, unknown>[];
}

let root: Root | null = null;
const onSelectDay = vi.fn<(d: Date) => void>();
const onShiftMonth = vi.fn<(delta: number) => void>();

function container() {
  const listeners = { addEventListener: () => undefined, removeEventListener: () => undefined };
  return { nodeType: 1, nodeName: "DIV", tagName: "DIV", ownerDocument: { nodeType: 9, ...listeners }, ...listeners };
}

async function renderCalendar(
  year: number,
  month: number,
  occurrences: Occurrence[],
  people: People = {},
  busyKeys: string[] = [],
  access: { meId?: string } = {},
  selectedDay: Date | null = null
) {
  rendered.records = [];
  rendered.rows = [];
  rendered.manage = [];
  root = createRoot(container());
  await act(async () =>
    root?.render(
      createElement(PaymentsCalendar, {
        year,
        month,
        occurrencesOf: (y: number, m: number) => occurrences.filter((o) => o.dueDate.getFullYear() === y && o.dueDate.getMonth() === m),
        people,
        selectedDay,
        onSelectDay,
        onShiftMonth,
        busyKeys,
        ...access,
        onTogglePaid: () => undefined,
        onOpen: () => undefined,
      })
    )
  );
  return cells();
}

function cells(): Cell[] {
  const out: Cell[] = [];
  for (const rec of rendered.records) {
    if (rec.type === "Pressable") {
      onSelectDay.mockClear();
      (rec.props.onPress as () => void)();
      out.push({ date: onSelectDay.mock.calls[0][0], views: [] });
    } else if (rec.type === "View" && out.length > 0) {
      out[out.length - 1].views.push(rec.props);
    }
  }
  return out;
}

function cellFor(all: Cell[], year: number, month: number, day: number): Cell {
  const cell = all.find(
    (c) => c.date.getFullYear() === year && c.date.getMonth() === month && c.date.getDate() === day
  );
  if (!cell) throw new Error(`no cell for ${year}-${month + 1}-${day}`);
  return cell;
}

function circleClass(cell: Cell): string {
  return String(cell.views[1].className);
}

function dots(cell: Cell): string[] {
  return cell.views.filter((v) => v.testID === "dot").map((v) => String(v.className));
}

function selectedLabels(): unknown[] {
  const chosen = rendered.records.filter((r) => r.type === "Pressable" && (r.props.accessibilityState as { selected: boolean }).selected);
  return chosen.map((r) => r.props.accessibilityLabel);
}

function occ(sourceId: string, day: Date, userId: string, isPaid: boolean): Occurrence {
  return {
    kind: "recurring",
    sourceId,
    name: sourceId,
    currency: "TRY",
    user_id: userId,
    team_id: null,
    dueDate: day,
    amount: 10,
    isPaid,
    period: "2026-07",
  };
}

beforeEach(() => {
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 6, 2, 12));
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("PaymentsCalendar today highlight", () => {
  it("highlights today's cell when today is in the shown month", async () => {
    const all = await renderCalendar(2026, 6, []);
    expect(circleClass(cellFor(all, 2026, 6, 2))).toContain("border-brand");
  });

  it("does not highlight any other day of the shown month", async () => {
    const all = await renderCalendar(2026, 6, []);
    const highlighted = all.filter((c) => circleClass(c).includes("border-brand"));
    expect(highlighted.map((c) => c.date.getDate())).toEqual([2]);
  });

  it("does not highlight today when it only appears as a trailing day of the previous month", async () => {
    const all = await renderCalendar(2026, 5, []);
    const today = cellFor(all, 2026, 6, 2);
    expect(circleClass(today)).not.toContain("border-brand");
  });
});

describe("PaymentsCalendar days of the neighbouring months", () => {
  it("lets them be tapped", async () => {
    const all = await renderCalendar(2026, 6, []);
    expect(cellFor(all, 2026, 5, 29)).toBeDefined();
    expect(cellFor(all, 2026, 7, 1)).toBeDefined();
    const pressables = rendered.records.filter((r) => r.type === "Pressable");
    expect(pressables.filter((r) => r.props.disabled)).toEqual([]);
  });
});

describe("PaymentsCalendar months", () => {
  it("lets a swipe change the month", async () => {
    await renderCalendar(2026, 6, []);
    expect(rendered.pager!.onShiftMonth).toBe(onShiftMonth);
  });

  it("makes room for the weeks of each month", async () => {
    await renderCalendar(2026, 6, []);
    expect(rendered.pager!.heightOf(2026, 6)).toBe(5 * 50);
    expect(rendered.pager!.heightOf(2026, 7)).toBe(6 * 50);
  });

  it("draws a neighbour with its own payments and the day it opens on", async () => {
    await renderCalendar(2026, 6, [occ("s1", new Date(2026, 7, 20), "u2", false)]);
    rendered.records = [];
    await act(async () => root?.unmount());
    root = createRoot(container());
    const august = rendered.pager!.renderMonth(2026, 7);
    await act(async () => root?.render(august));
    const all = cells();
    expect(dots(cellFor(all, 2026, 7, 20))).toHaveLength(1);
    expect(selectedLabels()).toEqual(["1 August"]);
  });
});

describe("PaymentsCalendar day label", () => {
  it("counts a payment made in two currencies once", async () => {
    const bill = occ("s1", new Date(2026, 6, 10), "u2", false);
    await renderCalendar(2026, 6, [bill, { ...bill, currency: "USD" }]);
    const labels = rendered.records.filter((r) => r.type === "Pressable").map((r) => r.props.accessibilityLabel);
    expect(labels).toContain("10 July, 1 payment");
  });
});

describe("PaymentsCalendar dots", () => {
  const dotOf = async (day: Date, isPaid: boolean) => {
    const all = await renderCalendar(2026, 6, [occ("s1", day, "u2", isPaid)]);
    const [dot] = dots(cellFor(all, 2026, 6, day.getDate()));
    return dot;
  };

  it("fills an overdue payment red and one still to come blue", async () => {
    expect(await dotOf(new Date(2026, 6, 1), false)).toContain("bg-red-700");
    await act(async () => root?.unmount());
    expect(await dotOf(new Date(2026, 6, 10), false)).toContain("bg-blue-600");
  });

  it("outlines a paid payment, even one whose day has passed", async () => {
    const dot = await dotOf(new Date(2026, 6, 1), true);
    expect(dot).toContain("border-green-700");
    expect(dot).not.toContain("bg-");
  });
});

describe("PaymentsCalendar people", () => {
  const people: People = { me: { name: "Ada", color: "#10B981" }, u2: { name: "Cansu", color: "#3B82F6" } };
  const day = new Date(2026, 6, 10);
  const tints = (all: Cell[], date: number) =>
    cellFor(all, 2026, 6, date).views.filter((v) => v.testID === "payer").map((v) => (v.style as { backgroundColor: string }).backgroundColor);
  const labels = () => rendered.records.filter((r) => r.type === "Text").map((r) => r.props.children);

  it("tints a day with its owner's colour and splits a shared one, the user first", async () => {
    const theirs = occ("a", day, "u2", false);
    const all = await renderCalendar(2026, 6, [theirs, occ("b", day, "me", true), { ...theirs, dueDate: new Date(2026, 6, 11) }], people, [], { meId: "me" });
    expect(tints(all, 10)).toEqual(["#10B981", "#3B82F6"]);
    expect(tints(all, 11)).toEqual(["#3B82F6"]);
    expect(tints(all, 12)).toEqual([]);
    expect(labels()).toEqual(expect.arrayContaining(["You", "Cansu"]));
  });

  it("pairs each person's initial with their colour in the key", async () => {
    await renderCalendar(2026, 6, [occ("a", day, "u2", false), occ("b", day, "me", false)], people, [], { meId: "me" });
    const swatches = rendered.records.flatMap((r, i) => {
      const colour = (r.props.style as { backgroundColor?: string } | undefined)?.backgroundColor;
      return colour && r.props.testID !== "payer" ? [[rendered.records[i + 1].props.children, colour]] : [];
    });
    expect(swatches).toEqual([
      ["A", "#10B981"],
      ["C", "#3B82F6"],
    ]);
  });

  it("leaves a day untinted when one of its payers is not known", async () => {
    const shared = [occ("a", day, "ghost", false), occ("b", day, "me", false)];
    const all = await renderCalendar(2026, 6, shared, people, [], { meId: "me" });
    expect(tints(all, 10)).toEqual([]);
  });

  it("has no key when every payment is the user's own", async () => {
    await renderCalendar(2026, 6, [occ("b", day, "me", false)], people, [], { meId: "me" });
    expect(labels()).not.toContain("You");
  });
});

describe("PaymentsCalendar shown day", () => {
  const shown = () => rendered.records.filter((r) => r.type === "Text").map((r) => r.props.children);

  it("shows today's payments before a day is tapped", async () => {
    await renderCalendar(2026, 6, []);
    expect(shown()).toContain("2 July");
  });

  it("shows the 1st of a month that is not the current one", async () => {
    await renderCalendar(2026, 8, []);
    expect(shown()).toContain("1 September");
  });
});

describe("PaymentsCalendar tapped day", () => {
  it("marks only the tapped day as selected", async () => {
    await renderCalendar(2026, 6, [], {}, [], {}, new Date(2026, 6, 10));
    expect(selectedLabels()).toEqual(["10 July"]);
  });
});

describe("PaymentsCalendar busy rows", () => {
  it("holds the day's instalment whose plan is being saved and leaves the reminder free", async () => {
    const day = new Date(2026, 6, 2);
    const loan: Occurrence = { ...occ("Loan", day, "u1", false), kind: "installment", period: undefined, installmentIndex: 3, totalInstallments: 12 };
    const power = occ("Power", day, "u1", false);
    const nextLoan: Occurrence = { ...loan, installmentIndex: 4 };
    await renderCalendar(2026, 6, [loan, power], {}, [savingKey(nextLoan)]);
    expect(rendered.rows).toEqual([
      ["Loan", true],
      ["Power", false],
    ]);
  });
});

describe("PaymentsCalendar row access", () => {
  it("lets the user manage their own payment on the day and not a teammate's", async () => {
    const day = new Date(2026, 6, 2);
    const teammate: Occurrence = { ...occ("Rent", day, "u2", false), team_id: "t1" };
    const mine = occ("Gym", day, "me", false);
    await renderCalendar(2026, 6, [teammate, mine], {}, [], { meId: "me" });
    expect(rendered.manage).toEqual([
      ["Rent", false],
      ["Gym", true],
    ]);
  });
});

describe("PaymentsCalendar dot cap", () => {
  it("draws at most four dots for a day with five occurrences", async () => {
    const day = new Date(2026, 6, 20);
    const five = ["a", "b", "c", "d", "e"].map((id) => occ(id, day, "u1", false));
    const all = await renderCalendar(2026, 6, five);
    expect(dots(cellFor(all, 2026, 6, 20))).toHaveLength(4);
  });

  it("draws one dot per occurrence below the cap", async () => {
    const day = new Date(2026, 6, 20);
    const three = ["a", "b", "c"].map((id) => occ(id, day, "u1", false));
    const all = await renderCalendar(2026, 6, three);
    expect(dots(cellFor(all, 2026, 6, 20))).toHaveLength(3);
  });
});
