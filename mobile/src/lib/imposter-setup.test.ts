import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ReactElement } from "react";
import { DEFAULT_SETUP, type ImposterSetup } from "@ptracker/shared/imposter";

const s = vi.hoisted(() => ({ open: false }));
vi.mock("react", async (load) => ({
  ...(await load<typeof import("react")>()),
  useState: () => [s.open, (next: boolean) => (s.open = next)],
}));
vi.mock("react-native", () => ({ Pressable: () => null, Text: () => null, View: () => null }));
vi.mock("@ptracker/shared/i18n", async (load) => {
  const actual = await load<typeof import("@ptracker/shared/i18n")>();
  return { ...actual, useLang: () => ({ t: actual.translationsFor("en") }) };
});
vi.mock("@/components/ui/primary-button", () => ({ PrimaryButton: () => null }));
vi.mock("@/components/games/setup-players-step", () => ({ SetupPlayersStep: () => null }));
vi.mock("@/components/games/setup-rules-step", () => ({ SetupRulesStep: () => null }));

import { Pressable } from "react-native";
import { ImposterSetupForm } from "@/components/games/imposter-setup";
import { SetupPlayersStep } from "@/components/games/setup-players-step";
import { SetupRulesStep } from "@/components/games/setup-rules-step";
import { PrimaryButton } from "@/components/ui/primary-button";

type Node = ReactElement<Record<string, unknown> & { children?: unknown }>;

const onChange = vi.fn();
const onStart = vi.fn();
const valid: ImposterSetup = { ...DEFAULT_SETUP, players: ["Ann", "Bob", "Cem"] };
const render = (value: ImposterSetup) => nodes(ImposterSetupForm({ value, onChange, onStart }));

function nodes(node: unknown): Node[] {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const el = node as Node;
  return [el, ...nodes(el.props.children)];
}

function text(node: unknown): string {
  if (Array.isArray(node)) return node.map(text).join("|");
  if (typeof node === "string") return node;
  if (!node || typeof node !== "object" || !("props" in node)) return "";
  return text((node as Node).props.children);
}

beforeEach(() => {
  vi.clearAllMocks();
  s.open = false;
});

describe("ImposterSetupForm", () => {
  it("starts from the same screen, with the players and the rules in one line", () => {
    const all = render({ ...valid, timerMinutes: 3 });
    expect(text(all[0])).toContain("3 players");
    expect(text(all[0])).toContain("Mixed words, 1 imposter, 3 min");
    expect(all.find((n) => n.type === SetupPlayersStep)!.props).toMatchObject({ onChange });
    expect(all.find((n) => n.type === PrimaryButton)!.props).toMatchObject({ onPress: onStart, disabled: false });
  });

  it("opens and closes the rules", () => {
    const toggle = () => render(valid).find((n) => n.type === Pressable)!;
    expect(render(valid).some((n) => n.type === SetupRulesStep)).toBe(false);
    (toggle().props.onPress as () => void)();
    expect(toggle().props.accessibilityState).toEqual({ expanded: true });
    expect(render(valid).find((n) => n.type === SetupRulesStep)!.props).toEqual({ value: valid, onChange });
    (toggle().props.onPress as () => void)();
    expect(render(valid).some((n) => n.type === SetupRulesStep)).toBe(false);
  });

  it("announces what blocks the start, a closed rule included", () => {
    const all = render({ ...valid, players: ["Ann"], imposterCount: 2 });
    const alert = all.find((n) => n.props.accessibilityRole === "alert")!;
    expect(alert.props.accessibilityLiveRegion).toBe("polite");
    expect(text(alert)).toBe("Add at least 3 players|Too many imposters for this many players");
    expect(all.find((n) => n.type === PrimaryButton)!.props.disabled).toBe(true);
    expect(render(valid).some((n) => n.props.accessibilityRole === "alert")).toBe(false);
  });
});
