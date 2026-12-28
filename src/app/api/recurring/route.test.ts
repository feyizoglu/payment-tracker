import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: vi.fn() }));

import { getSessionUser } from "@/lib/session";
import { seal } from "@/lib/sealed";
import { openWrite } from "@/lib/sealed-write";
import { supabaseAdmin } from "@/lib/supabase";
import { GET, POST } from "./route";

const insert = vi.fn();

function add(body: object, stored: object = {}) {
  const chain = { select: () => chain, single: async () => ({ data: stored, error: null }), insert: (row: object) => insert(openWrite(row)) };
  insert.mockReturnValue(chain);
  vi.mocked(supabaseAdmin).mockReturnValue({ from: () => chain } as unknown as ReturnType<typeof supabaseAdmin>);
  const req = new Request("http://localhost/api/recurring", { method: "POST", body: JSON.stringify({ name: "Dues", start_date: "2026-12-05", ...body }) });
  return POST(req as unknown as Parameters<typeof POST>[0]);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@b.com" });
});

describe("GET /api/recurring", () => {
  it("lists encrypted reminders and their entries decrypted", async () => {
    const amount_changes = [{ from: "2026-12-01", amount: 1000, currency: "TRY" }];
    const amounts = [{ currency: "USD", amount: 12 }];
    const data = [
      {
        id: "r-1",
        ...seal("recurring_payments", { name: "Dues", bank: "teb", amount_changes }),
        entries: [
          { id: "e-1", ...seal("recurring_entries", { amount: 900, amounts: null }) },
          { id: "e-2", ...seal("recurring_entries", { amount: null, amounts }) },
        ],
      },
    ];
    const query = (rows: unknown[]) => {
      const chain = { select: () => chain, order: () => chain, eq: async () => ({ data: rows, error: null }) };
      return chain;
    };
    vi.mocked(supabaseAdmin).mockReturnValue({ from: (table: string) => query(table === "team_members" ? [] : data) } as never);

    const res = await GET(new Request("http://localhost/api/recurring?filter=all") as never);

    expect([res.status, await res.json()]).toEqual([
      200,
      [
        {
          id: "r-1",
          name: "Dues",
          bank: "teb",
          amount_changes,
          entries: [
            { id: "e-1", amount: 900, amounts: null },
            { id: "e-2", amount: null, amounts },
          ],
        },
      ],
    ]);
  });
});

describe("POST /api/recurring", () => {
  it("answers with the added reminder decrypted", async () => {
    const amount_changes = [{ from: "2026-12-01", amount: 1000, currency: "TRY" }];
    const res = await add({ amount: 1000 }, { id: "r-1", ...seal("recurring_payments", { name: "Dues", amount_changes }) });
    expect(await res.json()).toEqual({ id: "r-1", name: "Dues", amount_changes });
  });

  it("stores the typed name", async () => {
    await add({ name: "Rent" });
    expect(insert.mock.lastCall![0]).toMatchObject({ name: "Rent" });
  });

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
