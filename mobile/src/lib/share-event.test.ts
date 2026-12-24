import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { act, createElement } from "react";
import type { EventDetail } from "@ptracker/shared/types";

const state = vi.hoisted(() => ({
  texts: [] as unknown[],
  press: null as null | (() => Promise<void>),
  toggle: null as null | ((on: boolean) => void),
  share: (_content: { message: string }) => Promise.resolve({}) as Promise<unknown>,
}));

vi.mock("react-native", async () => {
  const { Fragment, createElement: h } = await import("react");
  return {
    Share: { share: (content: { message: string }) => state.share(content) },
    Switch: ({ onValueChange }: { onValueChange: (on: boolean) => void }) => {
      state.toggle = onValueChange;
      return null;
    },
    Text: ({ children }: { children?: unknown }) => {
      state.texts.push(children);
      return null;
    },
    View: ({ children }: { children?: unknown }) => h(Fragment, null, children as never),
  };
});
vi.mock("@/components/ui/primary-button", () => ({
  PrimaryButton: ({ onPress }: { onPress: () => Promise<void> }) => {
    state.press = onPress;
    return null;
  },
}));
vi.mock("@ptracker/shared/i18n", async (load) => {
  const actual = await load<typeof import("@ptracker/shared/i18n")>();
  return { ...actual, useLang: () => ({ lang: "en", t: actual.translationsFor("en") }) };
});

import { ShareEvent } from "@/components/events/share-event";

interface Root {
  render(node: unknown): void;
  unmount(): void;
}
const { createRoot } = createRequire(import.meta.url)("react-dom/client") as { createRoot: (c: unknown) => Root };
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;

const person = (id: string, display_name: string) => ({ id, event_id: "e1", user_id: null, display_name, created_at: "" });
const event = {
  id: "e1", name: "Trip", event_date: null, created_by: "p1", status: "closed", created_at: "",
  participants: [person("p1", "Ann"), person("p2", "Ben")],
  expenses: [{
    id: "x1", event_id: "e1", description: "Dinner", amount_minor: 1000, currency: "TRY", paid_by: "p1", spent_on: "", created_by: null, created_at: "",
    shares: [{ participant_id: "p2", amount_minor: 1000 }],
  }],
  settlements: [],
} as EventDetail;

async function render(shown: EventDetail) {
  const listeners = { addEventListener: () => undefined, removeEventListener: () => undefined };
  root = createRoot({ nodeType: 1, nodeName: "DIV", tagName: "DIV", ownerDocument: { nodeType: 9, ...listeners }, ...listeners });
  await act(async () => root?.render(createElement(ShareEvent, { event: shown })));
}

beforeEach(() => {
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
  Object.assign(state, { texts: [], press: null, toggle: null });
});
afterEach(async () => {
  await act(async () => root?.unmount());
  vi.unstubAllGlobals();
});

describe("ShareEvent", () => {
  it("opens the phone's share menu, with the expenses only when asked", async () => {
    const share = vi.fn(async (_content: { message: string }) => ({}));
    state.share = share;
    await render(event);
    await act(async () => state.press!());
    expect(share.mock.lastCall![0].message).toMatch(/Ben → Ann: TRY\s10\.00/);
    expect(share.mock.lastCall![0].message).not.toContain("Dinner");
    await act(async () => state.toggle!(true));
    await act(async () => state.press!());
    expect(share.mock.lastCall![0].message).toContain("Dinner");
  });

  it("says when the menu could not open", async () => {
    state.share = async () => Promise.reject(new Error("no activity"));
    await render(event);
    await act(async () => state.press!());
    expect(state.texts).toContain("Could not share");
    state.share = async () => ({});
    state.texts = [];
    await act(async () => state.press!());
    expect(state.texts).not.toContain("Could not share");
  });

  it("is hidden while nothing was spent or paid", async () => {
    await render({ ...event, expenses: [] });
    expect(state.press).toBeNull();
    await act(async () => root?.unmount());
    await render({ ...event, expenses: [], settlements: [{ id: "s1", event_id: "e1", from_participant: "p2", to_participant: "p1", amount_minor: 500, currency: "TRY", created_by: null, created_at: "" }] });
    expect(state.press).not.toBeNull();
  });
});
