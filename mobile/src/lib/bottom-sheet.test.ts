import { describe, it, expect, vi } from "vitest";
import type { ReactElement } from "react";

vi.mock("react-native", () => ({
  KeyboardAvoidingView: () => null,
  Modal: () => null,
  Platform: { OS: "android" },
  Pressable: () => null,
  ScrollView: () => null,
}));
vi.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));

import { Pressable } from "react-native";
import { BottomSheet } from "@/components/ui/bottom-sheet";

type Node = ReactElement<Record<string, unknown> & { children?: unknown }>;

function nodes(node: unknown): Node[] {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const el = node as Node;
  return [el, ...nodes(el.props.children)];
}

// The two ways out that every sheet has: the back button and a tap beside it.
function dismissBothWays(locked: boolean) {
  const onClose = vi.fn();
  const sheet = BottomSheet({ visible: true, locked, onClose, closeLabel: "Close", children: null }) as Node;
  (sheet.props.onRequestClose as () => void)();
  (nodes(sheet).find((n) => n.type === Pressable)!.props.onPress as () => void)();
  return onClose;
}

describe("BottomSheet", () => {
  it("closes from the back button and the backdrop", () => {
    expect(dismissBothWays(false)).toHaveBeenCalledTimes(2);
  });

  it("stays open while it is locked", () => {
    expect(dismissBothWays(true)).not.toHaveBeenCalled();
  });
});
