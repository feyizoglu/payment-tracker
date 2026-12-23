import { describe, it, expect, vi } from "vitest";
import type { ReactElement } from "react";

vi.mock("react-native", () => ({ Pressable: () => null, Text: () => null, View: () => null }));

import { Pressable } from "react-native";
import { GameChoice } from "@/components/games/game-choice";

type Node = ReactElement<Record<string, unknown> & { children?: unknown }>;

function nodes(node: unknown): Node[] {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const el = node as Node;
  return [el, ...nodes(el.props.children)];
}

describe("GameChoice", () => {
  const onChange = vi.fn();
  const options = [
    { value: "a", label: "A" },
    { value: "b", label: "B" },
    { value: "c", label: "C", disabled: true },
  ];
  const [a, b, c] = nodes(GameChoice({ label: "Pick", value: "a", options, onChange })).filter((n) => n.type === Pressable);

  it("marks the current option and picks another", () => {
    expect(a.props.accessibilityState).toEqual({ selected: true });
    expect(b.props.accessibilityState).toEqual({ selected: false });
    (b.props.onPress as () => void)();
    expect(onChange).toHaveBeenCalledWith("b");
  });

  it("does not take a disabled option", () => {
    expect(c.props.disabled).toBe(true);
    expect(c.props.accessibilityState).toEqual({ disabled: true, selected: false });
  });
});
