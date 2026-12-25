import { describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), useState: (initial: unknown) => [initial, () => {}] }));
vi.mock("react-native", () => ({
  Modal: () => null,
  Pressable: () => null,
  ScrollView: () => null,
  Text: () => null,
  View: () => null,
}));
vi.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 48 }) }));
vi.mock("@/components/ui/field", () => ({ Field: () => null, inputBoxClass: "" }));
vi.mock("@/components/ui/icon", () => ({ Icon: () => null }));

import { Modal } from "react-native";
import { SelectField } from "@/components/ui/select-field";

type Node = ReactElement<Record<string, unknown> & { children?: unknown }>;

function nodes(node: unknown): Node[] {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const el = node as Node;
  return [el, ...nodes(el.props.children)];
}

describe("SelectField", () => {
  it("keeps its options above the phone's navigation bar", () => {
    const field = SelectField({ value: "", options: [{ value: "", label: "None" }], onChange: () => {} });
    const modal = nodes(field).find((n) => n.type === Modal)!;
    expect(modal.props.navigationBarTranslucent).toBe(true);
    const padded = nodes(modal).map((n) => (n.props.style as { paddingBottom?: number } | undefined)?.paddingBottom ?? 0);
    expect(Math.max(...padded)).toBeGreaterThan(48);
  });
});
