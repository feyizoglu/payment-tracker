import { toIsoDate } from "@/lib/dates";

// The ranges the Reports tab offers in one tap. Pure so the day arithmetic is testable.

export type PresetId = "month" | "days" | "quarter";

export interface ReportRange {
  start: string; // 'yyyy-MM-dd'
  end: string;
}

export function presetRanges(today: Date): Record<PresetId, ReportRange> {
  const year = today.getFullYear();
  const month = today.getMonth();
  const start = toIsoDate(today);
  const quarterEnd = new Date(year, month + 3, today.getDate() - 1);
  // A day the target month does not have rolls over, so stop at that month's last day.
  const quarterCap = new Date(year, month + 4, 0);
  return {
    month: { start: toIsoDate(new Date(year, month, 1)), end: toIsoDate(new Date(year, month + 1, 0)) },
    days: { start, end: toIsoDate(new Date(year, month, today.getDate() + 30)) },
    quarter: { start, end: toIsoDate(quarterEnd < quarterCap ? quarterEnd : quarterCap) },
  };
}

// The preset a range equals, so its button shows as chosen; null for hand-picked dates.
export function presetOf(range: ReportRange, today: Date): PresetId | null {
  const presets = presetRanges(today);
  const ids = Object.keys(presets) as PresetId[];
  return ids.find((id) => presets[id].start === range.start && presets[id].end === range.end) ?? null;
}
