import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { act, createElement, useState } from "react";

type Handler = (e: { translationX: number; velocityX: number; absoluteX: number }, success?: boolean) => void;
type Style = Record<string, unknown>;
interface Shared {
  get: () => number;
  set: (v: number | { to: number }) => void;
}

const state = vi.hoisted(() => ({
  shared: [] as Shared[],
  slides: [] as number[],
  views: [] as Record<string, unknown>[],
  handlers: {} as Record<string, Handler>,
  styles: [] as (() => Style)[],
  late: null as null | (() => void)[], // swipes on their way to the JS thread
  lateUI: null as null | (() => void)[], // redraws on their way to the UI thread
}));

vi.mock("react-native", async () => {
  const { Fragment, createElement: h } = await import("react");
  return {
    View: (props: Record<string, unknown>) => {
      if (props.pointerEvents) state.views.push(props);
      return h(Fragment, null, props.children as never);
    },
  };
});
vi.mock("react-native-gesture-handler", async () => {
  const { Fragment, createElement: h } = await import("react");
  const pass = ({ children }: { children?: unknown }) => h(Fragment, null, children as never);
  const pan: unknown = new Proxy({}, {
    get: (_t, name: string) => (value: Handler) => {
      state.handlers[name] = value;
      return pan;
    },
  });
  return { Gesture: { Pan: () => pan }, GestureDetector: pass };
});
vi.mock("react-native-reanimated", async () => {
  const { Fragment, createElement: h, useState } = await import("react");
  return {
    default: {
      View: (props: { children?: unknown; onLayout?: (e: unknown) => void }) => {
        props.onLayout?.({ nativeEvent: { layout: { width: 300 } } });
        return h(Fragment, null, props.children as never);
      },
    },
    Extrapolation: { CLAMP: "clamp" },
    interpolate: (x: number, input: number[], output: number[]) => {
      const at = Math.max(input[0], Math.min(input[2], x));
      const i = at < input[1] ? 0 : 1;
      return output[i] + (at - input[i]) * (output[i + 1] - output[i]);
    },
    useAnimatedStyle: (style: () => Style) => void state.styles.push(style),
    useSharedValue: (first: number) =>
      useState(() => {
        let value = first;
        const shared: Shared = {
          get: () => value,
          set: (next) => {
            if (typeof next === "number") value = next;
            else state.slides.push((value = next.to));
          },
        };
        state.shared.push(shared);
        return shared;
      })[0],
    withTiming: (to: number) => ({ to }),
  };
});
vi.mock("react-native-worklets", () => ({
  scheduleOnRN: (fn: (...args: number[]) => void, ...args: number[]) => void (state.late ? state.late.push(() => fn(...args)) : fn(...args)),
  scheduleOnUI: (fn: (...args: number[]) => void, ...args: number[]) => void (state.lateUI ? state.lateUI.push(() => fn(...args)) : fn(...args)),
}));

import { MonthPager } from "@/components/month-pager";

const { createRoot } = createRequire(import.meta.url)("react-dom/client") as {
  createRoot: (c: unknown) => { render(node: unknown): void; unmount(): void };
};
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot>;
const onShiftMonth = vi.fn<(delta: number) => void>();
const drawn = vi.fn((_y: number, _m: number) => null);

// The month as the screen above keeps it.
let change: (delta: number) => void;
function Owner() {
  const [index, setIndex] = useState(2026 * 12 + 11);
  change = (delta) => setIndex((i) => i + delta);
  state.views = [];
  state.styles = [];
  const shift = (delta: number) => {
    onShiftMonth(delta);
    change(delta);
  };
  return createElement(MonthPager, {
    year: Math.floor(index / 12), month: index % 12, header: null, renderMonth: drawn, onShiftMonth: shift,
    heightOf: (_y, m) => (m === 0 ? 300 : 250),
  });
}
const arrow = (delta: number) => act(async () => change(delta));
const swipe = (...args: Parameters<typeof drag>) => act(async () => drag(...args)());

const frame = () => state.styles[0]();
const offset = () => (state.styles[1]().transform as { translateX: number }[])[0].translateX;
function drag(dx: number, speed = 0, lead = 0) {
  // `translationX` starts again at 0 when the gesture is taken over, `lead` px after the touch.
  const e = { translationX: dx, velocityX: speed, absoluteX: 200 + lead + dx };
  state.handlers.onBegin({ translationX: 0, velocityX: 0, absoluteX: 200 });
  state.handlers.onStart({ translationX: 0, velocityX: 0, absoluteX: 200 + lead });
  state.handlers.onUpdate(e);
  return (success = true) => {
    state.handlers.onEnd(e, success);
    state.handlers.onFinalize(e, success);
  };
}

beforeEach(async () => {
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
  Object.assign(state, { shared: [], slides: [], handlers: {}, late: null, lateUI: null });
  onShiftMonth.mockClear();
  const listeners = { addEventListener: () => undefined, removeEventListener: () => undefined };
  root = createRoot({ nodeType: 1, nodeName: "DIV", tagName: "DIV", ownerDocument: { nodeType: 9, ...listeners }, ...listeners });
  drawn.mockClear();
  await act(async () => root.render(createElement(Owner)));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

describe("MonthPager", () => {
  it("draws the month between its neighbours, which cannot be tapped or read out", () => {
    expect(drawn.mock.calls).toEqual([[2026, 10], [2026, 11], [2027, 0]]);
    expect(state.views.map((v) => [v.pointerEvents, v.accessibilityElementsHidden])).toEqual([["none", true], ["auto", false], ["none", true]]);
    expect(state.views.map((v) => (v.style as Style).left)).toEqual(["-100%", "0%", "100%"]);
  });

  it("keeps the month under the finger and grows towards a taller neighbour", () => {
    drag(-150);
    expect(offset()).toBe(-150);
    expect(frame().height).toBe(275);
  });

  it("slides on to the next month and stays there once it is shown", async () => {
    await swipe(-150);
    expect(onShiftMonth.mock.calls).toEqual([[1]]);
    expect(offset()).toBe(-300);
    expect(state.slides).toHaveLength(1);
    expect(state.views.map((v) => (v.style as Style).left)).toEqual(["0%", "100%", "200%"]);
  });

  it("moves on from where the strip is when it is grabbed halfway through a slide", async () => {
    await swipe(-150);
    const position = state.shared[1];
    position.set(position.get() - 0.5);
    expect(offset()).toBe(-150);
    drag(-60);
    expect(offset()).toBeCloseTo(-210);
  });

  it("leaves a vertical move to the scrolling page and a slipping tap to the day", () => {
    expect(state.handlers.failOffsetY).toEqual([-10, 10]);
    expect(state.handlers.activeOffsetX).toEqual([-20, 20]);
  });

  it("springs back after a short drag", async () => {
    await swipe(-40);
    expect(onShiftMonth).not.toHaveBeenCalled();
    expect(offset()).toBe(0);
  });

  it("springs back when the system takes the gesture away", () => {
    drag(-150)(false);
    expect(onShiftMonth).not.toHaveBeenCalled();
    expect(offset()).toBe(0);
  });

  it("counts the way before the gesture was taken over in a quick flick", async () => {
    await swipe(-8, -700, -45);
    expect(onShiftMonth.mock.calls).toEqual([[1]]);
  });

  it("does not turn back when two swipes are drawn together", async () => {
    await act(async () => {
      drag(-150)();
      drag(-150)();
    });
    expect(state.slides.map((to) => to - state.slides[0])).toEqual([0, 1]);
    expect(offset()).toBe(-600);
  });

  it("follows the arrow after a swipe there and back that were drawn together", async () => {
    await act(async () => {
      drag(-150)();
      drag(150)();
    });
    expect(offset()).toBe(0);
    await arrow(1);
    expect(offset()).toBe(-300);
  });

  it("goes back when the arrow undoes a swipe before it is drawn", async () => {
    await act(async () => {
      drag(-150)();
      change(-1);
    });
    expect(offset()).toBe(0);
  });

  // The strip ends on the drawn month in whatever order the two threads hear from each other.
  it.each([
    ["one swipe", [-150], [], 0],
    ["two swipes", [-150, -150], [], -300],
    ["a swipe there and back", [-150, 150], [], 300],
    ["a swipe before and one after", [-150], [-150], -300],
  ])("ends on the drawn month after the previous arrow and %s that arrive late", async (_name, before, after, end) => {
    state.late = [];
    state.lateUI = [];
    before.forEach((dx) => drag(dx)());
    await arrow(-1);
    state.lateUI.splice(0).forEach((redraw) => redraw());
    after.forEach((dx) => drag(dx)());
    for (const deliver of state.late.splice(0)) await act(async () => deliver());
    state.lateUI.splice(0).forEach((redraw) => redraw());
    expect(offset()).toBe(end);
    state.late = state.lateUI = null;
    await swipe(-150);
    expect(offset()).toBe(end - 300);
  });

  it("follows two quick arrows there and back", async () => {
    state.lateUI = [];
    await arrow(1);
    await arrow(-1);
    state.lateUI.forEach((redraw) => redraw());
    expect(offset()).toBe(0);
  });

  it("goes back with the arrow to a month it was swiped away from", async () => {
    await swipe(-150);
    await arrow(-1);
    expect(offset()).toBe(0);
  });

  it("never slides over a month that is not drawn any more", async () => {
    await arrow(1);
    const position = state.shared[1];
    position.set(position.get() - 0.6);
    const seen: number[] = [];
    const { set } = position;
    position.set = (next) => {
      set(next);
      if (typeof next === "number") seen.push(offset());
    };
    await arrow(1);
    expect(seen).toEqual([-300]);
    expect(offset()).toBe(-600);
  });

  it("slides when an arrow changes the month and jumps to a far one", async () => {
    await arrow(1);
    expect(state.slides).toHaveLength(1);
    await arrow(6);
    expect(state.slides).toHaveLength(1);
    expect(offset()).toBe(-7 * 300);
  });

  it("swipes on from the month it jumped to", async () => {
    await arrow(6);
    const release = drag(-150);
    expect(offset()).toBe(-6 * 300 - 150);
    await act(async () => release());
    expect(offset()).toBe(-7 * 300);
  });
});
