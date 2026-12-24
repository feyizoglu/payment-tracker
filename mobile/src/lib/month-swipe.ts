const MIN_SHARE = 0.25; // of the calendar's width
const MIN_SPEED = 400; // px per second
const MIN_FLICK = 12; // px

/** How many months a finished swipe moves: 1 for the next, -1 for the previous, 0 to spring back. */
export function swipeMonths(dx: number, speed: number, width: number): -1 | 0 | 1 {
  "worklet";
  const flicked = Math.abs(speed) >= MIN_SPEED && Math.abs(dx) >= MIN_FLICK;
  // A flick back over the way just dragged takes the swipe back.
  if (flicked && Math.sign(speed) !== Math.sign(dx)) return 0;
  if (!flicked && Math.abs(dx) < width * MIN_SHARE) return 0;
  return dx < 0 ? 1 : -1;
}

/** Starts fast, ends slow. The first frame can carry a time from before the slide started, which must not move it back. */
export function easeOut(t: number): number {
  "worklet";
  return 1 - (1 - Math.max(0, t)) ** 3;
}

/** Months counted from year 0, so that neighbours are one apart across a new year too. */
export const monthIndex = (year: number, month: number) => year * 12 + month;
export const monthOfIndex = (index: number) => ({ year: Math.floor(index / 12), month: index % 12 });
