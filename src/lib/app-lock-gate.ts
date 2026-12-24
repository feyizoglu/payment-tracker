import { hasPin, type AppLockState } from "@/lib/app-lock";

export type LockScreen = "none" | "game" | "economy";

function inGames(path: string): boolean {
  return path === "/games" || path.startsWith("/games/");
}

function inEconomy(path: string): boolean {
  return path === "/economy" || path.startsWith("/economy/");
}

/** Pages that share one unlock: all of Economy, else only the page itself. */
export function unlockScope(path: string): string {
  return inEconomy(path) ? "/economy" : path;
}

/** Pages with no personal data, readable without signing in. */
function isPublic(path: string): boolean {
  return path === "/" || path === "/privacy";
}

export function lockScreenFor(path: string, state: AppLockState, economyUnlocked: boolean): LockScreen {
  if (!hasPin(state) || isPublic(path)) return "none";
  if (state.gameMode) return inGames(path) ? "none" : "game";
  if (inEconomy(path) && state.economyLock && !economyUnlocked) return "economy";
  return "none";
}

/** Pages that never lock, so they may render before the stored lock has been read. */
export function rendersBeforeLockRead(path: string): boolean {
  return isPublic(path) || inGames(path);
}
