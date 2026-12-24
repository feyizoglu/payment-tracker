import { useCallback, useLayoutEffect, useRef, useState, type FocusEvent } from "react";

const CONTROLS = "a[href], button, input, select, textarea, [tabindex]";

// Where each dialog was opened from: the control and the elements around it, nearest first.
const origins = new WeakMap<Element, HTMLElement[]>();

export function focusEdge(area: HTMLElement, edge: "first" | "last") {
  const controls = [...area.querySelectorAll<HTMLElement>(CONTROLS)].filter((el) => el.tabIndex >= 0);
  if (edge === "last") controls.reverse();
  for (const el of [...controls, area]) {
    el.focus({ preventScroll: el === area });
    // A disabled or hidden control refuses focus.
    if (document.activeElement === el) return;
  }
}

function originOf(openedFrom: HTMLElement | null): HTMLElement[] {
  // A dialog opened from another one that closed goes back to where the first was opened.
  const previous = openedFrom?.isConnected ? null : openedFrom?.closest('[role="dialog"]');
  if (previous) return origins.get(previous) ?? [];
  const path: HTMLElement[] = [];
  for (let el = openedFrom; el && el !== document.body; el = el.parentElement) path.push(el);
  return path;
}

const focusIsLost = () => !document.activeElement || document.activeElement === document.body;

function returnFocus([opener, ...around]: HTMLElement[]) {
  if (opener?.isConnected) opener.focus({ preventScroll: true });
  // The control can be gone (a row marked as paid) or hidden (a menu that closed).
  for (const area of around) {
    if (!focusIsLost()) return;
    if (area.isConnected) focusEdge(area, "first");
  }
}

export function holdFocus(dialog: HTMLElement, openedFrom: HTMLElement | null): () => void {
  const origin = originOf(openedFrom);
  origins.set(dialog, origin);
  if (!dialog.contains(document.activeElement)) dialog.focus({ preventScroll: true });

  // Focus can end up on the page behind: its control disappeared, or it came from the address bar.
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Tab" || document.activeElement?.closest('[role="dialog"]')) return;
    e.preventDefault();
    focusEdge(dialog, e.shiftKey ? "last" : "first");
  };
  document.addEventListener("keydown", onKey);
  return () => {
    document.removeEventListener("keydown", onKey);
    // Once the update is done: a dialog that stays, or the next one, keeps its focus.
    queueMicrotask(() => {
      if (!dialog.isConnected && focusIsLost()) returnFocus(origin);
    });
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
