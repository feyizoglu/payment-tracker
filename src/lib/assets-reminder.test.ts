import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/nudge", () => ({ sendNudge: vi.fn() }));

import { sendNudge } from "@/lib/nudge";
import { sendAssetsReminders } from "@/lib/assets-reminder";

const NOW = new Date("2027-01-15T18:00:00Z");
const old = "2027-01-01T18:00:00Z";
const fresh = "2027-01-08T18:00:00Z"; // exactly 7 days before NOW
type Row = { user_id: string; checked_at: string | null };
const sentNothing = { push: { sent: 0, invalidTokens: [], errors: [] }, webPush: { sent: 0, expiredEndpoints: [], errors: [] } };

function makeDb(rows: Row[], failFrom = Infinity) {
  const ranges: number[] = [];
  const chain = {
    select: () => chain,
    order: () => chain,
    range: async (from: number, to: number) => {
      ranges.push(from);
      return from >= failFrom ? { data: null, error: { message: "down" } } : { data: rows.slice(from, to + 1), error: null };
    },
  };
  return { ranges, from: vi.fn(() => chain) };
}

const remind = (db: ReturnType<typeof makeDb>) => sendAssetsReminders(db as never, NOW);
const reminded = () => vi.mocked(sendNudge).mock.calls[0]?.[1];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(sendNudge).mockResolvedValue(sentNothing);
});

describe("sendAssetsReminders", () => {
  it("reminds whoever has an asset that is old or was never checked, once", async () => {
    const summary = await remind(
      makeDb([
        { user_id: "fresh", checked_at: fresh },
        { user_id: "old", checked_at: old },
        { user_id: "old", checked_at: old },
        { user_id: "mixed", checked_at: fresh },
        { user_id: "mixed", checked_at: old },
        { user_id: "never", checked_at: null },
        { user_id: "just over", checked_at: "2027-01-08T17:59:59Z" },
      ])
    );
    expect(reminded()).toEqual(["old", "mixed", "never", "just over"]);
    expect(summary.users).toBe(4);
  });

  it("opens the update screen and names no bank or amount", async () => {
    await remind(makeDb([{ user_id: "u", checked_at: null }]));
    const [, , message, target] = vi.mocked(sendNudge).mock.calls[0];
    expect(message("u")).toEqual({ title: "💰 Varlıklarım", body: "Varlıklarını güncelleme zamanı." });
    expect(target).toEqual({ screen: "asset-check", url: "/economy/update" });
  });

  it("sends nothing when nobody is due", async () => {
    await remind(makeDb([{ user_id: "fresh", checked_at: fresh }]));
    await remind(makeDb([]));
    expect(vi.mocked(sendNudge).mock.calls.map((call) => call[1])).toEqual([[], []]);
  });

  it("reads every page", async () => {
    const db = makeDb([...Array.from({ length: 1000 }, () => ({ user_id: "a", checked_at: old })), { user_id: "b", checked_at: old }]);
    await remind(db);
    expect(db.ranges).toEqual([0, 1000]);
    expect(reminded()).toEqual(["a", "b"]);
  });

  it("still reminds the people it has read when a later page fails, and reports it", async () => {
    const summary = await remind(makeDb(Array.from({ length: 1000 }, () => ({ user_id: "a", checked_at: old })), 1000));
    expect(reminded()).toEqual(["a"]);
    expect(summary.errors).toEqual(["assets query failed: down"]);
  });
});
