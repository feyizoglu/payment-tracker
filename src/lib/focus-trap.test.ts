import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, useImperativeHandle, useLayoutEffect, type FocusEvent } from "react";
import { mount, unmount } from "@/test-utils/host";
import { focusEdge, holdFocus, useFocusTrap } from "./focus-trap";

type Key = { key: string; shiftKey: boolean; preventDefault: () => void };
let active: unknown;
let listeners: ((e: Key) => void)[];
const body = { closest: () => null };
const setActive = (el: unknown) => {
  active = el;
};

// Just enough of an element: a disabled one refuses focus, as in the browser.
class El {
  tabIndex = 0;
  isConnected = true;
  children: El[] = [];
  parent: El | null = null;
  constructor(readonly name: string, readonly disabled = false) {}
  focus() {
    if (!this.disabled) setActive(this);
  }
  add(...children: El[]) {
    for (const child of children) child.parent = this;
    this.children.push(...children);
    return this;
  }
  contains(el: unknown): boolean {
    return el === this || this.children.some((c) => c.contains(el));
  }
  get parentElement() {
    return this.parent;
  }
  closest(): El | null {
    return this.name === "dialog" ? this : (this.parent?.closest() ?? null);
  }
  querySelectorAll() {
    return this.children;
  }
}
const html = (el: El) => el as unknown as HTMLElement;
const dialogOf = (...children: El[]) => {
  const dialog = new El("dialog").add(...children);
  dialog.tabIndex = -1;
  return dialog;
};
const tab = (shiftKey = false) => {
  const preventDefault = vi.fn();
  for (const l of listeners) l({ key: "Tab", shiftKey, preventDefault });
  return preventDefault;
};

// React removes the dialog, which drops its focus on the page, and focus returns after that.
const closed = async (dialog: El, release: () => void, focused: unknown = body) => {
  dialog.isConnected = false;
  setActive(focused);
  release();
  await Promise.resolve();
};

beforeEach(() => {
  active = body;
  listeners = [];
  vi.stubGlobal("document", {
    body,
    get activeElement() {
      return active;
    },
    addEventListener: (_: string, fn: (e: Key) => void) => listeners.push(fn),
    removeEventListener: (_: string, fn: (e: Key) => void) => (listeners = listeners.filter((l) => l !== fn)),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("focusEdge", () => {
  it("goes to the first or the last control that takes focus", () => {
    const [off, name, save, busy] = [new El("off", true), new El("name"), new El("save"), new El("busy", true)];
    const dialog = dialogOf(off, name, save, busy);
    focusEdge(html(dialog), "first");
    expect(active).toBe(name);
    focusEdge(html(dialog), "last");
    expect(active).toBe(save);
  });

  it("stays on the dialog when no control takes focus", () => {
    const dialog = dialogOf(new El("busy", true));
    focusEdge(html(dialog), "first");
    expect(active).toBe(dialog);
  });
});

describe("holdFocus", () => {
  it("moves focus into the dialog and gives it back on close", async () => {
    const opener = new El("opener");
    opener.focus();
    const dialog = dialogOf(new El("close"));
    const release = holdFocus(html(dialog), html(opener));
    expect(active).toBe(dialog);
    await closed(dialog, release);
    expect(active).toBe(opener);
    expect(listeners).toHaveLength(0);
  });

  it("leaves focus on a field that already took it", () => {
    const name = new El("name");
    const dialog = dialogOf(new El("close"), name);
    name.focus();
    holdFocus(html(dialog), null);
    expect(active).toBe(name);
  });

  it("brings Tab back in after the focused control disappeared", () => {
    const [close, save] = [new El("close"), new El("save")];
    holdFocus(html(dialogOf(close, save)), null);
    active = body;
    expect(tab()).toHaveBeenCalled();
    expect(active).toBe(close);
    active = body;
    tab(true);
    expect(active).toBe(save);
  });

  it("leaves an ordinary Tab to the browser", () => {
    const close = new El("close");
    holdFocus(html(dialogOf(close, new El("save"))), null);
    close.focus();
    expect(tab()).not.toHaveBeenCalled();
    expect(active).toBe(close);
  });

  it("returns to the page when one dialog was opened from another that closed", async () => {
    const row = new El("row");
    const edit = new El("edit");
    const first = dialogOf(edit);
    const releaseFirst = holdFocus(html(first), html(row));
    const second = dialogOf(new El("save"));
    first.isConnected = edit.isConnected = false;
    releaseFirst();
    const releaseSecond = holdFocus(html(second), html(edit));
    await Promise.resolve();
    expect(active).toBe(second);
    await closed(second, releaseSecond);
    expect(active).toBe(row);
  });

  it("goes next to the control it was opened from when that is hidden or gone", async () => {
    const [toggle, teams] = [new El("toggle"), new El("teams", true)];
    new El("header", true).add(toggle, new El("menu", true).add(teams));
    const hidden = dialogOf(new El("save"));
    await closed(hidden, holdFocus(html(hidden), html(teams)));
    expect(active).toBe(toggle);

    const [paid, other] = [new El("paid"), new El("other")];
    new El("list", true).add(other, paid);
    const removed = dialogOf(new El("save"));
    const release = holdFocus(html(removed), html(paid));
    paid.isConnected = false;
    await closed(removed, release);
    expect(active).toBe(other);
  });

  it("leaves focus alone on close when the user already moved it", async () => {
    const [opener, elsewhere] = [new El("opener"), new El("elsewhere")];
    const dialog = dialogOf(new El("save"));
    const release = holdFocus(html(dialog), html(opener));
    elsewhere.focus();
    await closed(dialog, release, elsewhere);
    expect(active).toBe(elsewhere);
  });

  it("keeps a field's focus when the effect runs twice, as in development", async () => {
    const name = new El("name");
    const dialog = dialogOf(new El("close"), name);
    name.focus();
    holdFocus(html(dialog), html(new El("opener")))();
    holdFocus(html(dialog), html(new El("opener")));
    await Promise.resolve();
    expect(active).toBe(name);
  });

  it("brings Tab in from the page behind, but not from another dialog", () => {
    const close = new El("close");
    holdFocus(html(dialogOf(close)), null);
    const other = new El("other");
    dialogOf(other);
    other.focus();
    expect(tab()).not.toHaveBeenCalled();
    new El("behind").focus();
    expect(tab()).toHaveBeenCalled();
    expect(active).toBe(close);
  });
});

describe("useFocusTrap", () => {
  type Trap = ReturnType<typeof useFocusTrap>;
  interface Shown {
    dialog: El;
    onShow: (trap: Trap) => void;
  }
  function Shell({ trap, dialog, onShow }: Shown & { trap: Trap }) {
    useImperativeHandle(trap.ref, () => html(dialog) as HTMLDivElement, [dialog]);
    useLayoutEffect(() => onShow(trap), [trap, onShow]);
    return null;
  }
  function Dialog(shown: Shown) {
    return createElement(Shell, { ...shown, trap: useFocusTrap() });
  }
  const show = async (dialog: El, focusField = () => {}) => {
    const onShow = vi.fn<(trap: Trap) => void>(focusField);
    await mount(createElement(Dialog, { dialog, onShow }));
    return onShow.mock.calls[0][0];
  };
  const from = (el: El) => ({ relatedTarget: html(el) }) as unknown as FocusEvent;

  let opener: El, close: El, name: El, save: El, dialog: El;
  beforeEach(() => {
    [opener, close, name, save] = [new El("opener"), new El("close"), new El("name"), new El("save")];
    dialog = dialogOf(close, name, save);
    opener.focus();
  });
  afterEach(unmount);

  it("moves focus to the dialog on mount", async () => {
    await show(dialog);
    expect(active).toBe(dialog);
  });

  it("returns focus to the element that was active before a field in the dialog took it", async () => {
    await show(dialog, () => name.focus());
    expect(active).toBe(name);
    dialog.isConnected = false;
    setActive(body);
    await unmount();
    expect(active).toBe(opener);
  });

  it("wraps from the start of the dialog to its last control", async () => {
    const { before } = await show(dialog);
    before(from(close));
    expect(active).toBe(save);
  });

  it("enters at the first control when focus comes from the page before the dialog", async () => {
    const { before } = await show(dialog);
    before(from(opener));
    expect(active).toBe(close);
  });

  it("wraps from the end of the dialog to its first control", async () => {
    const { after } = await show(dialog);
    after(from(save));
    expect(active).toBe(close);
  });

  it("enters at the last control when focus comes from the page after the dialog", async () => {
    const { after } = await show(dialog);
    after(from(opener));
    expect(active).toBe(save);
  });
});
