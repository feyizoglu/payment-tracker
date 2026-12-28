import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/supabase", () => ({ supabaseAdmin: vi.fn(() => ({})) }));

import { open, seal } from "./sealed";
import { openWrite } from "./sealed-write";
import {
  addParticipant,
  createEvent,
  deleteExpense,
  deleteParticipant,
  deleteSettlement,
  findUserByEmail,
  insertExpense,
  insertSettlement,
  loadEventDetail,
  loadMyEvents,
  participantIsReferenced,
  replaceExpense,
  SettlementExceedsDebt,
  shareATeam,
  updateEvent,
} from "./events-repo";

type Result = { data?: unknown; error?: { message: string; code?: string } | null; count?: number | null; after?: Promise<void> };
type Call = { table: string; ops: [string, unknown[]][] };

function fakeDb(results: Record<string, Result[]>) {
  const calls: Call[] = [];
  // `p_x_enc` is recorded decrypted, as `x`.
  const secrets = (args: Record<string, unknown>) =>
    open(Object.fromEntries(Object.entries(args).map(([k, v]) => [k.endsWith("_enc") ? k.slice(2) : k, v])));
  const db = {
    rpc(name: string, args: unknown) {
      calls.push({ table: name, ops: [["rpc", [secrets(args as Record<string, unknown>)]]] });
      const result = (results[name] ?? []).shift() ?? {};
      return Promise.resolve({ data: null, error: null, ...result });
    },
    from(table: string) {
      const call: Call = { table, ops: [] };
      calls.push(call);
      const { after, ...result } = (results[table] ?? []).shift() ?? {};
      const builder: Record<string, unknown> = {
        then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
          Promise.resolve(after).then(() => ({ data: null, error: null, ...result })).then(resolve, reject),
      };
      for (const m of ["select", "insert", "update", "delete", "eq", "ilike", "in", "order", "single", "maybeSingle"]) {
        builder[m] = (...args: unknown[]) => {
          call.ops.push([m, args]);
          return builder;
        };
      }
      return builder;
    },
  };
  return { db: db as never, calls };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("createEvent", () => {
  it("stores the name encrypted", async () => {
    const { db, calls } = fakeDb({ events: [{ data: { id: "e1" } }] });
    await createEvent(db, "u1", "Trip", "2026-12-24");
    const [op, [row]] = calls[0].ops[0];
    expect([calls[0].table, op]).toEqual(["events", "insert"]);
    expect(openWrite(row)).toEqual({ name: "Trip", event_date: "2026-12-24", created_by: "u1" });
  });

  it("returns the stored event with its plain name", async () => {
    const { db } = fakeDb({ events: [{ data: { id: "e1", ...seal("events", { name: "Trip" }), status: "open" } }] });
    expect(await createEvent(db, "u1", "Trip", null)).toEqual({ id: "e1", name: "Trip", status: "open" });
  });

  it("deletes the event and rejects when the creator's participant insert fails", async () => {
    const { db, calls } = fakeDb({
      events: [{ data: { id: "e1" } }, {}],
      event_participants: [{ error: { message: "participant insert failed" } }],
    });
    await expect(createEvent(db, "u1", "Trip", null)).rejects.toThrow("participant insert failed");
    const eventCalls = calls.filter((c) => c.table === "events");
    expect(eventCalls[1].ops).toEqual([["delete", []], ["eq", ["id", "e1"]]]);
  });

  it("logs a failed rollback delete and still rejects with the participant error", async () => {
    const rollbackError = { message: "rollback failed" };
    const { db } = fakeDb({
      events: [{ data: { id: "e1" } }, { error: rollbackError }],
      event_participants: [{ error: { message: "participant insert failed" } }],
    });
    await expect(createEvent(db, "u1", "Trip", null)).rejects.toThrow("participant insert failed");
    expect(console.error).toHaveBeenCalledWith("events-repo createEvent rollback:", rollbackError);
  });
});

describe("updateEvent", () => {
  it("writes a new name only in its encrypted column", async () => {
    const { db, calls } = fakeDb({});
    await updateEvent(db, "e1", { name: "Trip" });
    expect(calls).toEqual([
      { table: "events", ops: [["update", [{ name: null, name_enc: expect.stringMatching(/^v1\./) }]], ["eq", ["id", "e1"]]] },
    ]);
    expect(open(calls[0].ops[0][1][0])).toEqual({ name: "Trip" });
  });
});

describe("insertExpense", () => {
  const input = { description: "Dinner", amount_minor: 200, currency: "TRY", paid_by: "p1", spent_on: "2026-10-16" } as never;
  const shares = [{ participant_id: "p1", amount_minor: 100 }, { participant_id: "p2", amount_minor: 100 }];

  it("writes the expense and its shares in one RPC and returns the new id", async () => {
    const { db, calls } = fakeDb({ event_expense_insert_sealed: [{ data: "x1" }] });
    expect(await insertExpense(db, "e1", "u1", input, shares)).toEqual({ id: "x1" });
    expect(calls).toEqual([
      {
        table: "event_expense_insert_sealed",
        ops: [
          [
            "rpc",
            [
              {
                p_event_id: "e1",
                p_created_by: "u1",
                description: "Dinner",
                amount_minor: 200,
                p_currency: "TRY",
                p_paid_by: "p1",
                p_spent_on: "2026-10-16",
                p_shares: shares,
              },
            ],
          ],
        ],
      },
    ]);
  });

  it("sends only participant_id and amount_minor for each share", async () => {
    const { db, calls } = fakeDb({ event_expense_insert_sealed: [{ data: "x1" }] });
    const dirty = [{ participant_id: "p1", amount_minor: 200, expense_id: "other", extra: 1 }] as never;
    await insertExpense(db, "e1", "u1", input, dirty);
    const args = calls[0].ops[0][1][0] as { p_shares: unknown };
    expect(args.p_shares).toEqual([{ participant_id: "p1", amount_minor: 200 }]);
  });

  it("rejects when the RPC errors", async () => {
    const { db } = fakeDb({ event_expense_insert_sealed: [{ error: { message: "share insert failed" } }] });
    await expect(insertExpense(db, "e1", "u1", input, shares)).rejects.toThrow("share insert failed");
  });
});

describe("replaceExpense", () => {
  const input = { description: "Taxi", amount_minor: 300, currency: "EUR", paid_by: "p2", spent_on: "2026-10-15" } as never;
  const shares = [{ participant_id: "p1", amount_minor: 300 }];

  it("replaces the expense and its shares in one RPC", async () => {
    const { db, calls } = fakeDb({ event_expense_replace_sealed: [{}] });
    await expect(replaceExpense(db, "x1", input, shares)).resolves.toBeUndefined();
    expect(calls).toEqual([
      {
        table: "event_expense_replace_sealed",
        ops: [
          [
            "rpc",
            [
              {
                p_expense_id: "x1",
                description: "Taxi",
                amount_minor: 300,
                p_currency: "EUR",
                p_paid_by: "p2",
                p_spent_on: "2026-10-15",
                p_shares: shares,
              },
            ],
          ],
        ],
      },
    ]);
  });

  it("rejects when the RPC errors", async () => {
    const { db } = fakeDb({ event_expense_replace_sealed: [{ error: { message: "replace failed" } }] });
    await expect(replaceExpense(db, "x1", input, shares)).rejects.toThrow("replace failed");
  });
});

describe.each([
  ["insertExpense", (db: never, input: never, shares: never) => insertExpense(db, "e1", "u1", input, shares)],
  ["replaceExpense", (db: never, input: never, shares: never) => replaceExpense(db, "x1", input, shares)],
])("%s shares", (_name, save) => {
  it("sends each amount only encrypted", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: "x1", error: null });
    const input = { description: "Dinner", amount_minor: 200, currency: "TRY", paid_by: "p1", spent_on: "2026-10-16" };
    const shares = [{ participant_id: "p1", amount_minor: 150 }, { participant_id: "p2", amount_minor: 50 }];
    await save({ rpc } as never, input as never, shares as never);
    expect(rpc.mock.calls.map(([, args]) => args.p_shares)).toStrictEqual([
      [
        { participant_id: "p1", amount_minor_enc: expect.stringMatching(/^v1\./) },
        { participant_id: "p2", amount_minor_enc: expect.stringMatching(/^v1\./) },
      ],
    ]);
  });
});

describe("findUserByEmail", () => {
  it("looks up the lowercased address with an exact match", async () => {
    const { db, calls } = fakeDb({ users: [{ data: { id: "u7" } }] });
    expect(await findUserByEmail(db, "Ann@Example.com")).toEqual({ id: "u7" });
    expect(calls[0].ops).toContainEqual(["eq", ["email", "ann@example.com"]]);
  });

  it("treats LIKE wildcards as literal characters", async () => {
    const { db, calls } = fakeDb({ users: [{ data: null }] });
    expect(await findUserByEmail(db, "*_%@x.com")).toBeNull();
    expect(calls[0].ops).toContainEqual(["eq", ["email", "*_%@x.com"]]);
    expect(calls[0].ops.map(([op]) => op)).not.toContain("ilike");
  });
});

describe.each([
  ["deleteExpense", deleteExpense, "event_expense_delete"],
  ["deleteSettlement", deleteSettlement, "event_settlement_delete"],
])("%s", (_name, remove, rpc) => {
  it("deletes through the function that locks the event first", async () => {
    const { db, calls } = fakeDb({});
    await remove(db, "x1");
    expect(calls).toEqual([{ table: rpc, ops: [["rpc", [{ p_id: "x1" }]]] }]);
  });

  it("rejects when the database refuses", async () => {
    const { db } = fakeDb({ [rpc]: [{ error: { message: "boom" } }] });
    await expect(remove(db, "x1")).rejects.toThrow("boom");
  });
});

describe("deleteParticipant", () => {
  it("says deleted when the row is gone", async () => {
    const { db, calls } = fakeDb({ event_participant_delete: [{ data: true }] });
    expect(await deleteParticipant(db, "p1")).toBe("deleted");
    expect(calls).toEqual([{ table: "event_participant_delete", ops: [["rpc", [{ p_id: "p1" }]]] }]);
  });

  it("says creator when the event belongs to the participant by now", async () => {
    const { db } = fakeDb({ event_participant_delete: [{ data: false }] });
    expect(await deleteParticipant(db, "p1")).toBe("creator");
  });

  it("says referenced on a foreign-key violation", async () => {
    const { db } = fakeDb({ event_participant_delete: [{ error: { message: "fk", code: "23503" } }] });
    expect(await deleteParticipant(db, "p1")).toBe("referenced");
  });

  it("rejects on any other error", async () => {
    const { db } = fakeDb({ event_participant_delete: [{ error: { message: "boom", code: "XX000" } }] });
    await expect(deleteParticipant(db, "p1")).rejects.toThrow("boom");
  });
});

describe("shareATeam", () => {
  it("is false when the users are in different teams", async () => {
    const { db } = fakeDb({
      team_members: [{ data: [{ team_id: "t1", user_id: "a" }, { team_id: "t2", user_id: "b" }] }],
    });
    expect(await shareATeam(db, "a", "b")).toBe(false);
  });

  it("is true when the users have a team in common", async () => {
    const { db } = fakeDb({
      team_members: [
        { data: [{ team_id: "t1", user_id: "a" }, { team_id: "t2", user_id: "b" }, { team_id: "t1", user_id: "b" }] },
      ],
    });
    expect(await shareATeam(db, "a", "b")).toBe(true);
  });
});

describe("addParticipant", () => {
  it("stores a guest's name encrypted", async () => {
    const { db, calls } = fakeDb({ event_participants: [{ data: { id: "p1" } }] });
    await addParticipant(db, "e1", { display_name: "Can" });
    const [op, [row]] = calls[0].ops[0];
    expect(op).toBe("insert");
    expect(openWrite(row)).toEqual({ event_id: "e1", display_name: "Can" });
  });

  it("returns the added guest with the plain name", async () => {
    const stored = { id: "p1", event_id: "e1", user_id: null, ...seal("event_participants", { display_name: "Can" }), user: null };
    const { db } = fakeDb({ event_participants: [{ data: stored }] });
    expect(await addParticipant(db, "e1", { display_name: "Can" })).toEqual({ id: "p1", event_id: "e1", user_id: null, display_name: "Can", user: null });
  });

  it("resolves to null on a unique violation", async () => {
    const { db } = fakeDb({ event_participants: [{ error: { message: "duplicate", code: "23505" } }] });
    expect(await addParticipant(db, "e1", { user_id: "u2" })).toBeNull();
  });

  it("rejects on any other error", async () => {
    const { db } = fakeDb({ event_participants: [{ error: { message: "fk violation", code: "23503" } }] });
    await expect(addParticipant(db, "e1", { user_id: "u2" })).rejects.toThrow("fk violation");
  });
});

describe("participantIsReferenced", () => {
  const counts = (paid: number, share: number, from: number, to: number) =>
    fakeDb({
      event_expenses: [{ count: paid }],
      event_expense_shares: [{ count: share }],
      event_settlements: [{ count: from }, { count: to }],
    });

  it("is true when only a settlement pays to the participant", async () => {
    expect(await participantIsReferenced(counts(0, 0, 0, 1).db, "p1")).toBe(true);
  });

  it("is false when nothing references the participant", async () => {
    expect(await participantIsReferenced(counts(0, 0, 0, 0).db, "p1")).toBe(false);
  });

  it("rejects when a check errors", async () => {
    const { db } = fakeDb({
      event_expenses: [{ count: 0 }],
      event_expense_shares: [{ error: { message: "shares check failed" } }],
      event_settlements: [{ count: 0 }, { count: 0 }],
    });
    await expect(participantIsReferenced(db, "p1")).rejects.toThrow("shares check failed");
  });
});

describe("loadEventDetail", () => {
  it("uses a preloaded event without querying events again", async () => {
    const { db, calls } = fakeDb({
      event_participants: [{ data: [] }],
      event_expenses: [{ data: [] }],
      event_settlements: [{ data: [] }],
    });
    const detail = await loadEventDetail(db, "e1", { id: "e1", name: "Trip" } as never);
    expect(detail).toEqual({ id: "e1", name: "Trip", participants: [], expenses: [], settlements: [] });
    expect(calls.map((c) => c.table)).not.toContain("events");
  });

  it("returns null without loading children when the event is missing", async () => {
    const { db, calls } = fakeDb({ events: [{ data: null }] });
    expect(await loadEventDetail(db, "e1")).toBeNull();
    expect(calls.map((c) => c.table)).toEqual(["events"]);
  });

  it("merges participants, expenses and settlements into the event", async () => {
    const { db } = fakeDb({
      events: [{ data: { id: "e1", name: "Trip" } }],
      event_participants: [{ data: [{ id: "p1" }] }],
      event_expenses: [{ data: [{ id: "x1" }] }],
      event_settlements: [{ data: [{ id: "s1" }] }],
    });
    expect(await loadEventDetail(db, "e1")).toEqual({
      id: "e1",
      name: "Trip",
      participants: [{ id: "p1" }],
      expenses: [{ id: "x1" }],
      settlements: [{ id: "s1" }],
    });
  });

  it("decrypts the event, its guests, expenses and shares", async () => {
    const { db } = fakeDb({
      events: [{ data: seal("events", { name: "Trip" }) }],
      event_participants: [{ data: [seal("event_participants", { display_name: "Can" })] }],
      event_expenses: [
        { data: [{ ...seal("event_expenses", { description: "Taxi", amount_minor: 100 }), shares: [seal("event_expense_shares", { amount_minor: 100 })] }] },
      ],
      event_settlements: [{ data: [seal("event_settlements", { amount_minor: 5 })] }],
    });
    expect(await loadEventDetail(db, "e1")).toEqual({
      name: "Trip",
      participants: [{ display_name: "Can" }],
      expenses: [{ description: "Taxi", amount_minor: 100, shares: [{ amount_minor: 100 }] }],
      settlements: [{ amount_minor: 5 }],
    });
  });

  it("asks for the encrypted form of every secret column it names", async () => {
    const { db, calls } = fakeDb({ events: [{ data: { id: "e1" } }] });
    await loadEventDetail(db, "e1");
    const columns = calls.flatMap((c) => c.ops.filter(([op]) => op === "select").map(([, args]) => String(args[0]))).join(" ");
    for (const field of ["display_name", "amount_minor"]) {
      expect(columns).toContain(field);
      expect(columns).toContain(`${field}_enc`);
    }
  });

  it("rejects when the expenses query errors", async () => {
    const { db } = fakeDb({
      events: [{ data: { id: "e1" } }],
      event_expenses: [{ error: { message: "expenses failed" } }],
    });
    await expect(loadEventDetail(db, "e1")).rejects.toThrow("expenses failed");
  });

  it("rejects when the settlements query errors", async () => {
    const { db } = fakeDb({
      events: [{ data: { id: "e1" } }],
      event_settlements: [{ error: { message: "settlements failed" } }],
    });
    await expect(loadEventDetail(db, "e1")).rejects.toThrow("settlements failed");
  });
});

describe("insertSettlement", () => {
  const input = { from_participant: "p2", to_participant: "p1", amount_minor: 500, currency: "TRY" };
  // `from` owes `to` the debt.
  const expense = (debt: number, from = "p2", to = "p1") => ({
    currency: "TRY",
    paid_by: to,
    ...seal("event_expenses", { amount_minor: debt }),
    shares: [{ participant_id: from, ...seal("event_expense_shares", { amount_minor: debt }) }],
  });
  const changed = { error: { message: "event changed", code: "P0410" } };
  const pay = (debts: number[], replies: Result[], settled: unknown[][] = []) => {
    const { db, calls } = fakeDb({
      events: debts.map((_, n) => ({ data: { ledger_version: n + 1 } })),
      event_expenses: debts.map((debt) => ({ data: debt ? [expense(debt)] : [] })),
      event_settlements: debts.map((_, n) => ({ data: settled[n] ?? [] })),
      event_settlement_insert_sealed: replies,
    });
    return { result: insertSettlement(db, "e1", "u1", input), sent: () => calls.filter((c) => c.table.endsWith("_sealed")) };
  };

  it("records a payment up to the whole debt, at the version the debt was computed from", async () => {
    const row = { id: "s1", event_id: "e1", created_by: "u1", ...input };
    const { result, sent } = pay([500], [{ data: seal("event_settlements", row) }]);
    expect(await result).toEqual(row);
    expect(sent().map((c) => c.ops)).toEqual([
      [["rpc", [{ p_event_id: "e1", p_created_by: "u1", p_from: "p2", p_to: "p1", amount_minor: 500, p_currency: "TRY", p_ledger_version: 1 }]]],
    ]);
  });

  it("refuses an amount above the debt, also after what was paid already", async () => {
    const above = pay([499], []);
    await expect(above.result).rejects.toBeInstanceOf(SettlementExceedsDebt);
    expect(above.sent()).toEqual([]);
    const paid = { ...input, ...seal("event_settlements", { amount_minor: 1 }) };
    await expect(pay([500], [], [[paid]]).result).rejects.toBeInstanceOf(SettlementExceedsDebt);
  });

  it.each([
    ["the receiver is owed", [expense(300), expense(200, "p2", "p3")]],
    ["the payer owes", [expense(300), expense(200, "p3", "p1")]],
  ])("refuses an amount above what %s when the other side is higher", async (_name, expenses) => {
    const settle = (amount_minor: number) => {
      const { db } = fakeDb({
        events: [{ data: { ledger_version: 1 } }],
        event_expenses: [{ data: expenses }],
        event_settlement_insert_sealed: [{ data: { id: "s1" } }],
      });
      return insertSettlement(db, "e1", "u1", { ...input, amount_minor });
    };
    await expect(settle(301)).rejects.toBeInstanceOf(SettlementExceedsDebt);
    expect(await settle(300)).toEqual({ id: "s1" });
  });

  it.each([
    ["events", "id"],
    ["event_expenses", "event_id"],
    ["event_settlements", "event_id"],
  ])("reads only this event's rows from %s", async (table, column) => {
    const { db, calls } = fakeDb({ events: [{ data: { ledger_version: 1 } }], event_expenses: [{ data: [expense(500)] }] });
    await insertSettlement(db, "e1", "u1", input);
    const filters = calls.filter((c) => c.table === table).map((c) => c.ops.filter(([op]) => op === "eq"));
    expect(filters).toEqual([[["eq", [column, "e1"]]]]);
  });

  it("starts no other read before it has the version", async () => {
    let release!: () => void;
    const after = new Promise<void>((resolve) => (release = resolve));
    const { db, calls } = fakeDb({ events: [{ data: { ledger_version: 1 }, after }], event_expenses: [{ data: [expense(500)] }] });
    const result = insertSettlement(db, "e1", "u1", input);
    await new Promise((done) => setTimeout(done));
    expect(calls.map((c) => c.table)).toEqual(["events"]);
    release();
    await result;
    expect(calls.map((c) => c.table)).toEqual(expect.arrayContaining(["event_expenses", "event_settlements"]));
  });

  it("computes the debt again when the event changed meanwhile", async () => {
    const again = pay([500, 600], [changed, { data: { id: "s1" } }]);
    expect(await again.result).toEqual({ id: "s1" });
    expect(again.sent()).toHaveLength(2);
    // Somebody else has just paid it.
    await expect(pay([500, 0], [changed]).result).rejects.toBeInstanceOf(SettlementExceedsDebt);
  });

  it("gives up on an event that keeps changing, and on any other error", async () => {
    const busy = pay(Array(6).fill(500), Array(6).fill(changed));
    await expect(busy.result).rejects.toThrow("event changed");
    expect(busy.sent()).toHaveLength(5);
    const missing = pay([500, 500], [{ error: { message: "rpc missing", code: "PGRST202" } }]);
    await expect(missing.result).rejects.toThrow("rpc missing");
    expect(missing.sent()).toHaveLength(1);
  });

  it.each(["events", "event_expenses", "event_settlements"])("rejects when the %s query errors", async (table) => {
    const { db } = fakeDb({ events: [{ data: { ledger_version: 1 } }], [table]: [{ error: { message: `${table} failed` } }] });
    await expect(insertSettlement(db, "e1", "u1", input)).rejects.toThrow(`${table} failed`);
  });
});

describe("loadMyEvents", () => {
  const ev = (id: string) => ({ id, name: id, event_date: null, created_by: "u1", status: "open", created_at: "" });
  const exp = (id: string, event_id: string) => ({ id, event_id, currency: "TRY", amount_minor: 100, paid_by: "p1", shares: [] });
  const set = (id: string, event_id: string) => ({ id, event_id, currency: "TRY", amount_minor: 10, from_participant: "p2", to_participant: "p1" });

  it("makes one query and returns nothing when the user is in no event", async () => {
    const { db, calls } = fakeDb({ event_participants: [{ data: [] }] });
    expect(await loadMyEvents(db, "u1")).toEqual([]);
    expect(calls.map((c) => c.table)).toEqual(["event_participants"]);
  });

  it("loads every event in four queries and groups the rows by event", async () => {
    const { db, calls } = fakeDb({
      event_participants: [{ data: [{ id: "p1", event_id: "e1" }, { id: "p9", event_id: "e2" }, { id: "p5", event_id: "e3" }] }],
      events: [{ data: [ev("e1"), ev("e2"), ev("e3")] }],
      event_expenses: [{ data: [exp("x1", "e1"), exp("x2", "e2"), exp("x3", "e1")] }],
      event_settlements: [{ data: [set("s1", "e2")] }],
    });
    const rows = await loadMyEvents(db, "u1");
    expect(calls.map((c) => c.table).sort()).toEqual(["event_expenses", "event_participants", "event_settlements", "events"]);
    for (const c of calls.filter((c) => c.table !== "event_participants")) {
      const key = c.table === "events" ? "id" : "event_id";
      expect(c.ops).toContainEqual(["in", [key, ["e1", "e2", "e3"]]]);
    }
    expect(calls.find((c) => c.table === "event_participants")?.ops).toContainEqual(["eq", ["user_id", "u1"]]);
    expect(rows).toEqual([
      { event: ev("e1"), myParticipantId: "p1", expenses: [exp("x1", "e1"), exp("x3", "e1")], settlements: [] },
      { event: ev("e2"), myParticipantId: "p9", expenses: [exp("x2", "e2")], settlements: [set("s1", "e2")] },
      { event: ev("e3"), myParticipantId: "p5", expenses: [], settlements: [] },
    ]);
  });

  it("decrypts the events, expenses, shares and settlements", async () => {
    const share = (amount_minor: number) => ({ participant_id: "p2", amount_minor });
    const { db } = fakeDb({
      event_participants: [{ data: [{ id: "p1", event_id: "e1" }] }],
      events: [{ data: [seal("events", ev("e1"))] }],
      event_expenses: [
        { data: [{ ...seal("event_expenses", { ...exp("x1", "e1"), description: "Taxi" }), shares: [seal("event_expense_shares", share(60))] }] },
      ],
      event_settlements: [{ data: [seal("event_settlements", set("s1", "e1"))] }],
    });
    expect(await loadMyEvents(db, "u1")).toEqual([
      {
        event: ev("e1"),
        myParticipantId: "p1",
        expenses: [{ ...exp("x1", "e1"), description: "Taxi", shares: [share(60)] }],
        settlements: [set("s1", "e1")],
      },
    ]);
  });

  it("leaves out an event that no longer exists", async () => {
    const { db } = fakeDb({
      event_participants: [{ data: [{ id: "p1", event_id: "e1" }, { id: "p2", event_id: "gone" }] }],
      events: [{ data: [ev("e1")] }],
      event_expenses: [{ data: [] }],
      event_settlements: [{ data: [] }],
    });
    expect((await loadMyEvents(db, "u1")).map((r) => r.event.id)).toEqual(["e1"]);
  });

  for (const table of ["event_participants", "events", "event_expenses", "event_settlements"]) {
    it(`rejects when the ${table} query errors`, async () => {
      const { db } = fakeDb({
        event_participants: [{ data: [{ id: "p1", event_id: "e1" }] }],
        events: [{ data: [ev("e1")] }],
        event_expenses: [{ data: [] }],
        event_settlements: [{ data: [] }],
        [table]: [{ error: { message: `${table} failed` } }],
      });
      await expect(loadMyEvents(db, "u1")).rejects.toThrow(`${table} failed`);
    });
  }
});
