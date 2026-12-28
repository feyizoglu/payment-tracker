import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getSessionUser: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: vi.fn() }));
vi.mock("@/lib/team-access", () => ({ addTarget: vi.fn(), teamIdsOf: vi.fn(), TEAMS_UNREADABLE: "x" }));

import { getSessionUser } from "@/lib/session";
import { seal } from "@/lib/sealed";
import { openWrite } from "@/lib/sealed-write";
import { supabaseAdmin } from "@/lib/supabase";
import { addTarget, teamIdsOf } from "@/lib/team-access";
import { GET, POST } from "./route";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getSessionUser).mockResolvedValue({ id: "u-1", email: "a@x" });
  vi.mocked(teamIdsOf).mockResolvedValue([]);
  vi.mocked(addTarget).mockResolvedValue({ userId: "u-1" });
});

describe("GET /api/payments", () => {
  it("lists encrypted payments and their overrides decrypted", async () => {
    const amounts = [{ currency: "USD", amount: 12 }];
    const data = [
      {
        id: "p-1",
        ...seal("payments", { name: "Car", amount: 750.5, bank: "teb" }),
        overrides: [
          { id: "o-1", ...seal("payment_overrides", { amount: 800, amounts: null }) },
          { id: "o-2", ...seal("payment_overrides", { amount: null, amounts }) },
        ],
      },
    ];
    const query = { select: () => query, order: () => query, eq: async () => ({ data, error: null }) };
    vi.mocked(supabaseAdmin).mockReturnValue({ from: () => query } as never);

    const res = await GET(new Request("http://localhost/api/payments?filter=all") as never);

    expect([res.status, await res.json()]).toEqual([
      200,
      [
        {
          id: "p-1",
          name: "Car",
          amount: 750.5,
          bank: "teb",
          overrides: [
            { id: "o-1", amount: 800, amounts: null },
            { id: "o-2", amount: null, amounts },
          ],
        },
      ],
    ]);
  });
});

describe("POST /api/payments", () => {
  const insert = vi.fn();
  const add = (body: object, stored: object = {}) => {
    insert.mockReturnValue({ select: () => ({ single: async () => ({ data: stored, error: null }) }) });
    vi.mocked(supabaseAdmin).mockReturnValue({ from: () => ({ insert }) } as never);
    const payment = { name: "Car", amount: 750.5, start_date: "2026-12-05", total_installments: 6, ...body };
    return POST(new Request("http://localhost/api/payments", { method: "POST", body: JSON.stringify(payment) }) as never);
  };

  it("answers with the added payment decrypted", async () => {
    const res = await add({}, { id: "p-1", ...seal("payments", { name: "Car", amount: 750.5 }) });
    expect([res.status, await res.json()]).toEqual([201, { id: "p-1", name: "Car", amount: 750.5 }]);
  });

  it("stores what was typed, with no installment paid yet", async () => {
    await add({ currency: "USD" });
    expect(openWrite(insert.mock.lastCall![0])).toMatchObject({
      name: "Car",
      amount: 750.5,
      currency: "USD",
      start_date: "2026-12-05",
      total_installments: 6,
      paid_installments: 0,
    });
  });

  it("400s for an amount that is not a number, and adds nothing", async () => {
    expect((await add({ amount: "abc" })).status).toBe(400);
    expect(insert).not.toHaveBeenCalled();
  });
});
