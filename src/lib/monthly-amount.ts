// The monthly amount in a request: undefined when it is not named, null when it is cleared, false when it
// cannot be used.
export function readMonthlyAmount(value: unknown): number | null | undefined | false {
  if (value === undefined || value === null) return value;
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : false;
}
