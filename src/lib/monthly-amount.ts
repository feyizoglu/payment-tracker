// The monthly amount in a request: undefined when it is not named, null when it is cleared, false when it
// cannot be used.
export function readMonthlyAmount(value: unknown): number | null | undefined | false {
  if (value === undefined || value === null) return value;
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : false;
}

// 'yyyy-MM' or 'yyyy-MM-dd' as the first day of that month; null when it is not a month.
export function readMonth(value: unknown): string | null {
  const match = /^(\d{4}-(?:0[1-9]|1[0-2]))(?:-\d{2})?$/.exec(String(value));
  return match ? `${match[1]}-01` : null;
}
