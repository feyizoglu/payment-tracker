import { describe, it, expect } from "vitest";
import { EMPTY_LOCK, type AppLockState } from "@/lib/app-lock";
import { lockScreenFor, rendersBeforeLockRead } from "@/lib/app-lock-gate";

const withPin: AppLockState = { ...EMPTY_LOCK, pinHash: "h", salt: "s" };

describe("lockScreenFor", () => {
  it("never locks without a PIN", () => {
    expect(lockScreenFor("/economy", EMPTY_LOCK, false)).toBe("none");
  });

  it("keeps sign-in, the privacy policy and the games open in game mode, locks everything else", () => {
    const game = { ...withPin, gameMode: true };
    expect(lockScreenFor("/", game, false)).toBe("none");
    expect(lockScreenFor("/privacy", game, false)).toBe("none");
    expect(lockScreenFor("/games", game, false)).toBe("none");
    expect(lockScreenFor("/games/imposter", game, false)).toBe("none");
    expect(lockScreenFor("/dashboard", game, false)).toBe("game");
    expect(lockScreenFor("/events/abc", game, false)).toBe("game");
    expect(lockScreenFor("/economy", game, true)).toBe("game");
    expect(lockScreenFor("/gamesx", game, false)).toBe("game");
    expect(lockScreenFor("/words", game, false)).toBe("game");
    expect(lockScreenFor("/words/review", game, false)).toBe("game");
    expect(lockScreenFor("/words/race", game, false)).toBe("game");
  });

  it("locks Economy per visit when the economy lock is on", () => {
    const eco = { ...withPin, economyLock: true };
    expect(lockScreenFor("/economy", eco, false)).toBe("economy");
    expect(lockScreenFor("/economy", eco, true)).toBe("none");
    expect(lockScreenFor("/dashboard", eco, false)).toBe("none");
    expect(lockScreenFor("/economy", withPin, false)).toBe("none");
  });
});

describe("rendersBeforeLockRead", () => {
  it("only lets sign-in, the privacy policy and the games render before the lock is read", () => {
    expect(rendersBeforeLockRead("/")).toBe(true);
    expect(rendersBeforeLockRead("/privacy")).toBe(true);
    expect(rendersBeforeLockRead("/games")).toBe(true);
    expect(rendersBeforeLockRead("/games/imposter")).toBe(true);
    expect(rendersBeforeLockRead("/gamesx")).toBe(false);
    expect(rendersBeforeLockRead("/dashboard")).toBe(false);
    expect(rendersBeforeLockRead("/economy")).toBe(false);
  });
});
