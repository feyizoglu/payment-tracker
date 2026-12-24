import { useCallback, useLayoutEffect, useRef, useState, type FocusEvent } from "react";

const CONTROLS = "a[href], button, input, select, textarea, [tabindex]";

// Which element each open or closed dialog was opened from.
const openers = new WeakMap<Element, HTMLElement | null>();

export function focusEdge(dialog: HTMLElement, edge: "first" | "last") {
  const controls = [...dialog.querySelectorAll<HTMLElement>(CONTROLS)].filter((el) => el.tabIndex >= 0);
  if (edge === "last") controls.reverse();
  for (const el of controls) {
    el.focus();
    // A disabled or hidden control refuses focus.
    if (document.activeElement === el) return;
  }
  dialog.focus();
}

export function holdFocus(dialog: HTMLElement, openedFrom: HTMLElement | null): () => void {
  // A dialog opened from another one that closed goes back to where the first was opened.
  const previous = openedFrom?.isConnected ? null : openedFrom?.closest('[role="dialog"]');
  const opener = previous ? (openers.get(previous) ?? null) : openedFrom;
  openers.set(dialog, opener);
  if (!dialog.contains(document.activeElement)) dialog.focus({ preventScroll: true });

  // When the focused control disappears, focus falls to the page and Tab would go on behind the dialog.
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Tab" || (document.activeElement && document.activeElement !== document.body)) return;
    e.preventDefault();
    focusEdge(dialog, e.shiftKey ? "last" : "first");
  };
  document.addEventListener("keydown", onKey);
  return () => {
    document.removeEventListener("keydown", onKey);
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  };
}

// `before` and `after` go on empty focusable elements around the dialog. They leave the Tab
// steps inside a date field or a radio group to the browser.
export function useFocusTrap() {
  const ref = useRef<HTMLDivElement>(null);
  const [openedFrom] = useState(() => (typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null)));

  useLayoutEffect(() => {
    if (ref.current) return holdFocus(ref.current, openedFrom);
  }, [openedFrom]);

  const before = useCallback((e: FocusEvent) => {
    if (ref.current) focusEdge(ref.current, ref.current.contains(e.relatedTarget) ? "last" : "first");
  }, []);
  const after = useCallback((e: FocusEvent) => {
    if (ref.current) focusEdge(ref.current, ref.current.contains(e.relatedTarget) ? "first" : "last");
  }, []);
  return { ref, before, after };
}
