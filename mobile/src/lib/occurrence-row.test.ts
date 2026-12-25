import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { ReactElement } from "react";
import type { Occurrence } from "@ptracker/shared/types";

vi.mock("react-native", () => ({ Pressable: () => null, Text: () => null, View: () => null }));
vi.mock("@/components/ui/icon", () => ({ Icon: () => null }));
vi.mock("@ptracker/shared/i18n", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ptracker/shared/i18n")>();
  return { ...actual, useLang: () => ({ lang: "tr", t: actual.translationsFor("tr") }) };
});

import { Pressable, Text } from "react-native";
import { OccurrenceRow } from "@/components/occurrence-row";
import { ReportRow } from "@/components/report-row";

type Props = Record<string, unknown> & { children?: unknown };
type Node = ReactElement<Props>;

const bill: Occurrence = {
  kind: "recurring", sourceId: "r-1", name: "Elektrik", currency: "TRY", user_id: "ece", team_id: null,
  dueDate: new Date(2026, 11, 24), amount: 1140, isPaid: false, period: "2026-12-01",
};
const people = { me: { name: "Selin", color: "#111111" }, ece: { name: "Ece", color: "#222222" } };
const onTogglePaid = vi.fn();
const onOpen = vi.fn();

function nodes(node: unknown): Node[] {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const el = node as Node;
  return [el, ...nodes(el.props.children)];
}

const row = (o: Occurrence, busy = false, canManage = true) =>
  OccurrenceRow({ occurrence: o, people, meId: "me", busy, canManage, onTogglePaid, onOpen }) as Node;
const texts = (tree: Node) => nodes(tree).filter((n) => n.type === Text).map((n) => n.props.children);
const buttons = (tree: Node) => nodes(tree).filter((n) => n.type === Pressable);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 22, 12));
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("OccurrenceRow", () => {
  it("shows when it is due, how often, whose it is, and the amount", () => {
    expect(texts(row(bill))).toEqual(["Elektrik", "24 Ara Per", "Her ay", "E", "Ece", "₺1.140,00"]);
  });

  it("says how late an unpaid payment is and names the reader as you", () => {
    const shown = texts(row({ ...bill, user_id: "me", dueDate: new Date(2026, 11, 15) }));
    expect(shown).toContain("7 gün gecikti");
    expect(shown).toContain("Sen");
  });

  it("asks for the amount when the month has none", () => {
    expect(texts(row({ ...bill, amount: null }))).toContain("Tutar gir");
  });

  it("does not ask for the amount of someone else's payment", () => {
    const shown = texts(row({ ...bill, amount: null }, false, false));
    expect(shown).toContain("Tutar yok");
    expect(shown).not.toContain("Tutar gir");
  });

  it("ticks from the circle and opens from the rest of the row", () => {
    const [circle, rest] = buttons(row(bill));
    (circle.props.onPress as () => void)();
    expect(onTogglePaid).toHaveBeenCalledWith(bill);
    expect(onOpen).not.toHaveBeenCalled();
    (rest.props.onPress as () => void)();
    expect(onOpen).toHaveBeenCalledWith(bill);
  });

  it("locks the circle of a payment only its owner can change", () => {
    const [circle, rest] = buttons(row(bill, false, false));
    expect(circle.props.disabled).toBe(true);
    expect(circle.props.accessibilityState).toEqual({ checked: false, disabled: true });
    expect(rest.props.disabled).toBeFalsy();
  });

  it("locks the circle, not the row, while its change is being saved", () => {
    const [circle, rest] = buttons(row(bill, true));
    expect(circle.props.disabled).toBe(true);
    expect(rest.props.disabled).toBeUndefined();
  });
});

describe("ReportRow", () => {
  it("is read-only and marks a paid payment", () => {
    const tree = ReportRow({ occurrence: { ...bill, isPaid: true } }) as Node;
    expect(texts(tree)).toEqual(["Elektrik", "Ödendi, 24 Ara Per, Her ay", "₺1.140,00"]);
    expect(buttons(tree)).toEqual([]);
  });

  it("says so when there is no amount", () => {
    expect(texts(ReportRow({ occurrence: { ...bill, amount: null } }) as Node)).toContain("Tutar yok");
  });
});
