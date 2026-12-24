import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hooks = vi.hoisted(() => ({ effects: [] as Array<() => void | (() => void)> }));
const trap = vi.hoisted(() => ({ ref: { current: null }, before: () => undefined, after: () => undefined }));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useEffect: (effect: () => void | (() => void)) => {
      hooks.effects.push(effect);
    },
  };
});

vi.mock("@/lib/i18n", () => ({ useLang: () => ({ t: { close: "CLOSE" } }) }));

vi.mock("@/lib/focus-trap", () => ({ useFocusTrap: () => trap }));

import type { ReactElement } from "react";
import Modal from "./Modal";

type Listener = (e: { key: string; defaultPrevented?: boolean; isComposing?: boolean }) => void;
let keyListeners: Listener[];
const onClose = vi.fn();

const open = (locked = false) => {
  Modal({ title: "Pay", locked, onClose, children: null });
  for (const effect of hooks.effects) effect();
};
const press = (e: Parameters<Listener>[0]) => {
  for (const l of keyListeners) l(e);
};

beforeEach(() => {
  hooks.effects.length = 0;
  onClose.mockClear();
  keyListeners = [];
  vi.stubGlobal("window", {
    addEventListener: (type: string, fn: Listener) => type === "keydown" && keyListeners.push(fn),
    removeEventListener: (type: string, fn: Listener) => {
      if (type === "keydown") keyListeners = keyListeners.filter((l) => l !== fn);
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Modal", () => {
  it("closes on Escape", () => {
    open();
    press({ key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("leaves an Escape that cancels typing or that another control already handled", () => {
    open();
    press({ key: "Escape", isComposing: true });
    press({ key: "Escape", defaultPrevented: true });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("stays open on Escape while a save is running", () => {
    open(true);
    expect(keyListeners).toHaveLength(1);
    press({ key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("puts the focus trap on the dialog and on a focusable element at each side of it", () => {
    const parts: ReactElement<Record<string, unknown>>[] = Modal({ title: "Pay", onClose, children: null }).props.children;
    const at = parts.findIndex((p) => p.props.role === "dialog");
    expect(parts[at].props.ref).toBe(trap.ref);
    expect(parts[at].props.tabIndex).toBe(-1);
    expect(parts[at - 1].props).toMatchObject({ tabIndex: 0, onFocus: trap.before });
    expect(parts[at + 1].props).toMatchObject({ tabIndex: 0, onFocus: trap.after });
  });
});
