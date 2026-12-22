import { describe, it, expect, vi } from "vitest";
import type { ReactElement } from "react";

vi.mock("react-native", () => ({ Text: () => null, View: () => null }));
vi.mock("@/components/ui/icon-button", () => ({ IconButton: () => null }));
vi.mock("@ptracker/shared/i18n", () => ({
  useLang: () => ({
    t: { games: "GAMES", wordsTitle: "WORDS", addPayment: "ADD", previousMonth: "PREV", nextMonth: "NEXT" },
    lang: "tr",
  }),
}));
vi.mock("@/lib/calendar", () => ({ formatMonthYear: () => "March 2026" }));

import { IconButton } from "@/components/ui/icon-button";
import { MonthHeader } from "@/components/month-header";

type Props = Record<string, unknown> & { children?: unknown };
type Node = ReactElement<Props>;

function render(over: { onOpenGames?: () => void; onOpenWords?: () => void } = {}) {
  const calls = { onPrev: vi.fn(), onNext: vi.fn(), onAdd: vi.fn() };
  return { tree: MonthHeader({ year: 2026, month: 2, ...calls, ...over }) as Node, calls };
}

function nodes(node: unknown): Node[] {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const el = node as Node;
  return [el, ...nodes(el.props.children)];
}

const button = (tree: Node, label: string) => nodes(tree).find((n) => n.type === IconButton && n.props.label === label);
const press = (tree: Node, label: string) => (button(tree, label)!.props.onPress as () => void)();

describe("MonthHeader", () => {
  it("moves between months and adds a payment", () => {
    const { tree, calls } = render();
    press(tree, "PREV");
    press(tree, "NEXT");
    press(tree, "ADD");
    expect(calls.onPrev).toHaveBeenCalledTimes(1);
    expect(calls.onNext).toHaveBeenCalledTimes(1);
    expect(calls.onAdd).toHaveBeenCalledTimes(1);
  });

  it("shows games and words only when they can be opened", () => {
    const { tree } = render();
    expect(button(tree, "GAMES")).toBeUndefined();
    expect(button(tree, "WORDS")).toBeUndefined();
  });

  it("opens games and My Words from their own buttons", () => {
    const onOpenGames = vi.fn();
    const onOpenWords = vi.fn();
    const { tree } = render({ onOpenGames, onOpenWords });
    press(tree, "GAMES");
    expect(onOpenGames).toHaveBeenCalledTimes(1);
    expect(onOpenWords).not.toHaveBeenCalled();
    press(tree, "WORDS");
    expect(onOpenWords).toHaveBeenCalledTimes(1);
  });

  it("shows the games and words buttons each without the other", () => {
    const words = render({ onOpenWords: vi.fn() }).tree;
    expect(button(words, "WORDS")).toBeDefined();
    expect(button(words, "GAMES")).toBeUndefined();
    const games = render({ onOpenGames: vi.fn() }).tree;
    expect(button(games, "GAMES")).toBeDefined();
    expect(button(games, "WORDS")).toBeUndefined();
  });
});
