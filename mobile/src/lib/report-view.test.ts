import { describe, it, expect } from "vitest";
import { presetOf, presetRanges } from "@/lib/report-view";

describe("presetRanges", () => {
  it("covers the whole month, 30 days counting today, and three months from today", () => {
    expect(presetRanges(new Date(2026, 11, 22))).toEqual({
      month: { start: "2026-12-01", end: "2026-12-31" },
      days: { start: "2026-12-22", end: "2027-01-20" },
      quarter: { start: "2026-12-22", end: "2027-03-21" },
    });
  });

  it("ends the month preset on the real last day of February", () => {
    expect(presetRanges(new Date(2026, 1, 10)).month.end).toBe("2026-02-28");
    expect(presetRanges(new Date(2028, 1, 10)).month.end).toBe("2028-02-29");
  });

  it("ends the month preset on the last day of a 30-day month and of December", () => {
    expect(presetRanges(new Date(2026, 3, 1)).month.end).toBe("2026-04-30");
    expect(presetRanges(new Date(2026, 11, 5)).month).toEqual({ start: "2026-12-01", end: "2026-12-31" });
  });

  it("counts the 30 days across a short February", () => {
    expect(presetRanges(new Date(2026, 0, 31)).days).toEqual({ start: "2026-01-31", end: "2026-03-01" });
  });

  it("does not run past a shorter target month", () => {
    // 29 Feb 2027 does not exist and would roll into March.
    expect(presetRanges(new Date(2026, 10, 30)).quarter.end).toBe("2027-02-28");
  });
});

describe("presetOf", () => {
  const today = new Date(2026, 11, 22);

  it("names the preset a range equals", () => {
    const presets = presetRanges(today);
    expect(presetOf(presets.month, today)).toBe("month");
    expect(presetOf(presets.quarter, today)).toBe("quarter");
  });

  it("names none for hand-picked dates", () => {
    expect(presetOf({ start: "2026-12-05", end: "2026-12-31" }, today)).toBeNull();
  });
});
