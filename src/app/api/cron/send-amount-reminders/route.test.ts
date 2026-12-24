import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({ supabaseAdmin: vi.fn(() => "db") }));
vi.mock("@/lib/amount-reminder", () => ({ sendAmountReminders: vi.fn() }));

import { sendAmountReminders } from "@/lib/amount-reminder";
import { GET } from "./route";

const summary = {
  users: 1,
  push: { sent: 1, invalidTokens: [], errors: [] },
  webPush: { sent: 0, expiredEndpoints: [], errors: [] },
  errors: [] as string[],
};
const get = (authorization: string) => GET(new Request("http://localhost/x", { headers: { authorization } }) as never);

beforeEach(() => {
  vi.clearAllMocks();
  process.env.CRON_SECRET = "s3cret";
  vi.mocked(sendAmountReminders).mockResolvedValue(summary);
});

describe("GET /api/cron/send-amount-reminders", () => {
  it("401s without the cron secret", async () => {
    expect((await get("Bearer wrong")).status).toBe(401);
    expect(sendAmountReminders).not.toHaveBeenCalled();
  });

  it("sends the reminders and returns the summary", async () => {
    const res = await get("Bearer s3cret");
    expect(res.status).toBe(200);
    expect(sendAmountReminders).toHaveBeenCalledWith("db", expect.any(Date));
    expect(await res.json()).toMatchObject({ users: 1, push: { sent: 1 } });
  });

  it("shows red when the payments could not be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(sendAmountReminders).mockResolvedValue({ ...summary, errors: ["down"] });
    expect((await get("Bearer s3cret")).status).toBe(500);
  });

  // Vercel reads the schedule as UTC; Turkey is UTC+3 all year.
  it("runs every day at 20:30 in Turkey", () => {
    const { crons } = JSON.parse(readFileSync("vercel.json", "utf8"));
    expect(crons).toContainEqual({ path: "/api/cron/send-amount-reminders", schedule: "30 17 * * *" });
  });
});
