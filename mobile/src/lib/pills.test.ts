import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ReactElement } from "react";

vi.mock("react-native", () => ({ Pressable: () => null, ScrollView: () => null, Text: () => null, View: () => null }));

import { Pressable } from "react-native";
import { Pills } from "@/components/ui/pills";
import type { SelectOption } from "@/components/ui/select-field";

type Props = Record<string, unknown> & { children?: unknown };
type Node = ReactElement<Props>;

const onChange = vi.fn();
const options: SelectOption[] = [
  { value: "all", label: "All" },
  { value: "personal", label: "Personal" },
  { value: "t-1", label: "Home" },
];

function render(value: string | null, fill = false): Node {
  return Pills({ value, options, onChange, fill }) as Node;
}

function nodes(node: unknown): Node[] {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const el = node as Node;
  return [el, ...nodes(el.props.children)];
}

const pills = (tree: Node) => nodes(tree).filter((n) => n.type === Pressable);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Pills", () => {
  it("sends the value of the pressed option", () => {
    const [, personal] = pills(render("all"));
    (personal.props.onPress as () => void)();
    expect(onChange).toHaveBeenCalledWith("personal");
  });

  it("marks only the chosen option as selected", () => {
    const states = pills(render("personal")).map((p) => p.props.accessibilityState);
    expect(states).toEqual([{ selected: false }, { selected: true }, { selected: false }]);
  });

  it("marks no option as selected when there is no value", () => {
    const states = pills(render(null, true)).map((p) => p.props.accessibilityState);
    expect(states).toEqual([{ selected: false }, { selected: false }, { selected: false }]);
  });
});
