import { describe, expect, it } from "vitest";
import { easeOut, monthIndex, monthOfIndex, swipeMonths } from "./month-swipe";

describe("swipeMonths", () => {
  it("follows a drag over a quarter of the width", () => {
    expect(swipeMonths(-90, 0, 360)).toBe(1);
    expect(swipeMonths(90, 0, 360)).toBe(-1);
    expect(swipeMonths(-80, 0, 360)).toBe(0);
  });

  it("follows a short flick", () => {
    expect(swipeMonths(-25, -700, 360)).toBe(1);
    expect(swipeMonths(25, 700, 360)).toBe(-1);
    expect(swipeMonths(-5, -700, 360)).toBe(0);
  });

  it("stays when the finger flicks back", () => {
    expect(swipeMonths(-150, 700, 360)).toBe(0);
    expect(swipeMonths(150, -700, 360)).toBe(0);
  });
});

describe("easeOut", () => {
  it("never moves back before it starts", () => {
    expect([-0.2, 0, 0.5, 1].map(easeOut)).toEqual([0, 0, 0.875, 1]);
  });
});

describe("monthIndex", () => {
  it("puts January right after December", () => {
    expect(monthIndex(2027, 0) - monthIndex(2026, 11)).toBe(1);
    expect(monthOfIndex(monthIndex(2026, 11))).toEqual({ year: 2026, month: 11 });
    expect(monthOfIndex(monthIndex(2027, 0))).toEqual({ year: 2027, month: 0 });
  });
});
