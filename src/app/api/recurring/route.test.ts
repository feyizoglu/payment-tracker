import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: vi.fn() }));

import { getSessionUser } from "@/lib/session";
import { openWrite } from "@/lib/sealed-write";
import { supabaseAdmin } from "@/lib/supabase";
import { POST } from "./route";

const insert = vi.fn();

function add(body: object) {
  const chain = { select: () => chain, single: async () => ({ data: {}, error: null }), insert: (row: object) => insert(openWrite(row)) };
  insert.mockReturnValue(chain);
  vi.mocked(supabaseAdmin).mockReturnValue({ from: () => chain } as unknown as ReturnType<typeof supabaseAdmin>);
  const req = new Request("http://localhost/api/recurring", { method: "POST", body: JSON.stringify({ name: "Dues", start_date: "2026-12-05", ...body }) });
  return POST(req as unknown as Parameters<typeof POST>[0]);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
});

describe("POST /api/recurring", () => {
  it("stores the monthly amount from the first month on", async () => {
    expect((await add({ amount: 1000 })).status).toBe(201);
    expect(insert.mock.lastCall![0]).toMatchObject({ day_of_month: 5, start_month: "2026-12-01", amount_changes: [{ from: "2026-12-01", amount: 1000, currency: "TRY" }] });
  });

  it("does not name the column without an amount", async () => {
    await add({});
    expect(insert.mock.lastCall![0]).not.toHaveProperty("amount_changes");
  });

  it("stores the amount in the chosen currency, and refuses one it does not know", async () => {
    await add({ amount: 30, currency: "USD" });
    expect(insert.mock.lastCall![0].amount_changes).toEqual([{ from: "2026-12-01", amount: 30, currency: "USD" }]);
    expect((await add({ amount: 30, currency: "XXX" })).status).toBe(400);
  });

  it("refuses an amount that is not a positive number", async () => {
    for (const amount of [0, -5, "1000"]) expect((await add({ amount })).status).toBe(400);
    expect(insert).not.toHaveBeenCalled();
  });
});
