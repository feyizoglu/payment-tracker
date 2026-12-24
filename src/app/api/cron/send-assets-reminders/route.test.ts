import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({ supabaseAdmin: vi.fn(() => "db") }));
vi.mock("@/lib/assets-reminder", () => ({ sendAssetsReminders: vi.fn() }));

import { sendAssetsReminders } from "@/lib/assets-reminder";
import { GET } from "./route";

const summary = {
  users: 2,
  push: { sent: 2, invalidTokens: [], errors: [] as string[] },
  webPush: { sent: 0, expiredEndpoints: [], errors: [] as string[] },
  errors: [] as string[],
};
const get = (authorization: string) => GET(new Request("http://localhost/x", { headers: { authorization } }) as never);

beforeEach(() => {
  vi.clearAllMocks();
  process.env.CRON_SECRET = "s3cret";
  vi.mocked(sendAssetsReminders).mockResolvedValue(summary);
});

describe("GET /api/cron/send-assets-reminders", () => {
  it("401s without the cron secret", async () => {
    expect((await get("Bearer wrong")).status).toBe(401);
    expect(sendAssetsReminders).not.toHaveBeenCalled();
  });

  it("sends the reminders and returns the summary", async () => {
    const res = await get("Bearer s3cret");
    expect(res.status).toBe(200);
    expect(sendAssetsReminders).toHaveBeenCalledWith("db", expect.any(Date));
    expect(await res.json()).toMatchObject({ users: 2, push: { sent: 2 } });
  });

  it("shows red when the assets could not be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(sendAssetsReminders).mockResolvedValue({ ...summary, errors: ["assets query failed: down"] });
    expect((await get("Bearer s3cret")).status).toBe(500);
  });

  it("shows red when there were people to remind but nothing went out", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const push = { sent: 0, invalidTokens: [], errors: ["devices query failed: down"] };
    vi.mocked(sendAssetsReminders).mockResolvedValue({ ...summary, push });
    expect((await get("Bearer s3cret")).status).toBe(500);
  });

  it.each([
    ["phone", { push: { sent: 0, invalidTokens: ["tok"], errors: ["DeviceNotRegistered"] } }],
    ["browser", { push: { ...summary.push, sent: 0 }, webPush: { sent: 0, expiredEndpoints: ["e"], errors: ["gone"] } }],
  ])("stays green when the only address was a dead %s, which is cleaned up", async (_name, sent) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(sendAssetsReminders).mockResolvedValue({ ...summary, ...sent });
    expect((await get("Bearer s3cret")).status).toBe(200);
  });

  // Vercel reads the schedule as UTC; Turkey is UTC+3 all year.
  it("runs on the 1st and the 15th at 21:00 in Turkey", () => {
    const { crons } = JSON.parse(readFileSync("vercel.json", "utf8"));
    expect(crons).toContainEqual({ path: "/api/cron/send-assets-reminders", schedule: "0 18 1,15 * *" });
  });
});
