import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

// Runs the real schema file in an in-process Postgres.
const schema = readFileSync("supabase-schema.sql", "utf8");
const LABEL = "Deleted user";
let db: PGlite;

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [ANN, BOB, CAN, TEAM, EVENT] = [1, 2, 3, 10, 20].map(id);

const rows = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;
const count = async (table: string, where = "true") =>
  (await rows<{ n: number }>(`select count(*)::int as n from ${table} where ${where}`))[0].n;
const remove = async (user: string) =>
  (await rows<{ done: boolean }>("select account_delete($1, $2) as done", [user, LABEL]))[0].done;

async function team(creator: string, members: [user: string, role: string, joined: string][]) {
  await db.query("insert into teams (id, name, created_by) values ($1, 'Home', $2)", [TEAM, creator]);
  for (const [user, role, joined] of members)
    await db.query("insert into team_members (team_id, user_id, role, joined_at) values ($1, $2, $3, $4)", [TEAM, user, role, joined]);
}

async function payment(user: string, teamId: string | null, name: string) {
  await db.query(
    "insert into payments (team_id, user_id, name, amount, start_date, day_of_month, total_installments) values ($1, $2, $3, 100, '2026-01-01', 1, 2)",
    [teamId, user, name]
  );
}

async function event(creator: string, people: { id: string; user?: string; guest?: string }[]) {
  await db.query("insert into events (id, name, created_by) values ($1, 'Trip', $2)", [EVENT, creator]);
  for (const [i, p] of people.entries())
    await db.query("insert into event_participants (id, event_id, user_id, display_name, created_at) values ($1, $2, $3, $4, $5)", [
      p.id, EVENT, p.user ?? null, p.guest ?? null, `2026-01-0${i + 1}`,
    ]);
}

const expense = (by: string, paidBy: string, sharedBy: string[], amount: number) =>
  db.query("select event_expense_insert($1, $2, 'Dinner', $3, 'TRY', $4, '2026-01-05', $5)", [
    EVENT, by, amount, paidBy,
    JSON.stringify(sharedBy.map((participant_id) => ({ participant_id, amount_minor: amount / sharedBy.length }))),
  ]);

const balance = async (participant: string) =>
  Number((await rows<{ b: string }>("select event_participant_balance($1, $2, 'TRY') as b", [EVENT, participant]))[0].b);

beforeAll(async () => {
  db = new PGlite();
  await db.exec("create role anon; create role authenticated;");
  await db.exec(schema);
}, 60_000);

beforeEach(async () => {
  await db.exec("truncate users cascade");
  for (const [user, name] of [[ANN, "ann"], [BOB, "bob"], [CAN, "can"]])
    await db.query("insert into users (id, email, name) values ($1, $2, $3)", [user, `${name}@x.com`, name]);
});

describe("account_delete", () => {
  it("is part of a schema file that can be applied again", async () => {
    await db.exec(schema);
    expect(await count("users")).toBe(3);
  }, 60_000);

  it("is closed to the public keys", async () => {
    const [grant] = await rows(
      "select has_function_privilege('anon', 'account_delete(uuid, text)', 'execute') as anon, has_function_privilege('authenticated', 'account_delete(uuid, text)', 'execute') as authenticated"
    );
    expect(grant).toEqual({ anon: false, authenticated: false });
  });

  it("says false for somebody who does not exist", async () => {
    expect(await remove(id(99))).toBe(false);
    expect(await count("users")).toBe(3);
  });

  it("deletes the person's own records and nobody else's", async () => {
    for (const user of [ANN, BOB]) {
      await payment(user, null, "Laptop");
      await db.query("insert into payment_overrides (payment_id, installment_index) select id, 0 from payments where user_id = $1", [user]);
      await db.query("insert into recurring_payments (user_id, name, day_of_month, start_month) values ($1, 'Rent', 1, '2026-01-01')", [user]);
      await db.query("insert into recurring_entries (recurring_id, period) select id, '2026-01-01' from recurring_payments where user_id = $1", [user]);
      await db.query("insert into assets (user_id, bank_name, currency, amount) values ($1, 'Bank', 'TRY', 5)", [user]);
      await db.query("insert into vocab_words (user_id, word, word_key) values ($1, 'cat', 'cat')", [user]);
      await db.query("insert into devices (user_id, expo_push_token) values ($1, $2)", [user, `t-${user}`]);
      await db.query("insert into web_push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, $2, 'k', 'a')", [user, `e-${user}`]);
    }
    expect(await remove(ANN)).toBe(true);
    expect(await count("users", `id = '${ANN}'`)).toBe(0);
    for (const table of ["payments", "recurring_payments", "assets", "vocab_words", "devices", "web_push_subscriptions"]) {
      expect([table, await count(table), await count(table, `user_id = '${BOB}'`)]).toEqual([table, 1, 1]);
    }
    expect(await count("payment_overrides")).toBe(1);
    expect(await count("recurring_entries")).toBe(1);
  });
});

describe("account_delete, teams", () => {
  it("makes the member who joined first the owner, and keeps the others' payments", async () => {
    await team(ANN, [[ANN, "owner", "2026-01-01"], [CAN, "member", "2026-01-03"], [BOB, "member", "2026-01-02"]]);
    await payment(ANN, TEAM, "Ann's");
    await payment(BOB, TEAM, "Bob's");
    await remove(ANN);
    expect(await rows("select created_by from teams")).toEqual([{ created_by: BOB }]);
    expect(await rows("select user_id, role from team_members order by joined_at")).toEqual([
      { user_id: BOB, role: "owner" },
      { user_id: CAN, role: "member" },
    ]);
    expect(await rows("select name from payments")).toEqual([{ name: "Bob's" }]);
  });

  it("promotes nobody while another owner is left", async () => {
    await team(ANN, [[ANN, "owner", "2026-01-01"], [BOB, "member", "2026-01-02"], [CAN, "owner", "2026-01-03"]]);
    await remove(ANN);
    expect(await rows("select created_by from teams")).toEqual([{ created_by: CAN }]);
    expect(await rows("select role from team_members where user_id = $1", [BOB])).toEqual([{ role: "member" }]);
  });

  it("leaves a team somebody else owns as it is", async () => {
    await team(BOB, [[BOB, "owner", "2026-01-02"], [ANN, "member", "2026-01-01"], [CAN, "member", "2026-01-03"]]);
    await remove(ANN);
    expect(await rows("select created_by from teams")).toEqual([{ created_by: BOB }]);
    expect(await rows("select user_id, role from team_members order by joined_at")).toEqual([
      { user_id: BOB, role: "owner" },
      { user_id: CAN, role: "member" },
    ]);
  });

  it("deletes a team with nobody else in it", async () => {
    await team(ANN, [[ANN, "owner", "2026-01-01"]]);
    await remove(ANN);
    expect(await count("teams")).toBe(0);
  });

  it("hands the team on again when the new owner leaves too", async () => {
    await team(ANN, [[ANN, "owner", "2026-01-01"], [BOB, "member", "2026-01-02"], [CAN, "member", "2026-01-03"]]);
    await remove(ANN);
    await remove(BOB);
    expect(await rows("select user_id, role from team_members")).toEqual([{ user_id: CAN, role: "owner" }]);
    await remove(CAN);
    expect(await count("teams")).toBe(0);
  });
});

describe("account_delete, events", () => {
  const [PA, PB, PC, PG] = [31, 32, 33, 34].map(id);

  it("passes the event on, keeps every balance and leaves no name or account behind", async () => {
    await event(ANN, [{ id: PA, user: ANN }, { id: PG, guest: "Guest" }, { id: PB, user: BOB }, { id: PC, user: CAN }]);
    await expense(ANN, PA, [PA, PB, PC], 9000);
    await expense(BOB, PB, [PA, PB], 1000);
    await db.query("select event_settlement_insert($1, $2, $3, $4, 500, 'TRY')", [EVENT, ANN, PC, PA]);
    const before = await Promise.all([PA, PB, PC].map(balance));
    await remove(ANN);
    expect(await rows("select created_by from events")).toEqual([{ created_by: BOB }]);
    expect(await Promise.all([PA, PB, PC].map(balance))).toEqual(before);
    expect(await rows("select user_id, display_name from event_participants where id = $1", [PA])).toEqual([
      { user_id: null, display_name: LABEL },
    ]);
    expect(await rows("select created_by from event_expenses order by amount_minor")).toEqual([{ created_by: BOB }, { created_by: null }]);
    expect(await rows("select created_by from event_settlements")).toEqual([{ created_by: null }]);
  });

  it("works in an event somebody else created", async () => {
    await event(BOB, [{ id: PB, user: BOB }, { id: PA, user: ANN }]);
    await expense(ANN, PA, [PA, PB], 1000);
    await remove(ANN);
    expect(await rows("select created_by from events")).toEqual([{ created_by: BOB }]);
    expect(await balance(PB)).toBe(-500);
  });

  it("removes a participant no record refers to", async () => {
    await event(BOB, [{ id: PB, user: BOB }, { id: PA, user: ANN }]);
    await remove(ANN);
    expect(await rows("select id from event_participants")).toEqual([{ id: PB }]);
  });

  it("deletes an event that only has guests left", async () => {
    await event(ANN, [{ id: PA, user: ANN }, { id: PG, guest: "Guest" }]);
    await expense(ANN, PG, [PA, PG], 1000);
    await remove(ANN);
    expect(await count("events")).toBe(0);
    expect(await count("event_expenses")).toBe(0);
  });

  it("clears the creator of a record in an event the person is no longer in", async () => {
    await event(BOB, [{ id: PB, user: BOB }, { id: PC, user: CAN }]);
    await expense(ANN, PB, [PB, PC], 1000);
    expect(await remove(ANN)).toBe(true);
    expect(await rows("select created_by from event_expenses")).toEqual([{ created_by: null }]);
  });
});

describe("event_participant_delete", () => {
  const [PA, PB, PC] = [31, 32, 33].map(id);
  const leave = async (participant: string) =>
    (await rows<{ done: boolean }>("select event_participant_delete($1) as done", [participant]))[0].done;

  it("removes a participant, and is fine with one who is already gone", async () => {
    await event(ANN, [{ id: PA, user: ANN }, { id: PB, user: BOB }]);
    expect(await leave(PB)).toBe(true);
    expect(await leave(PB)).toBe(true);
    expect(await rows("select id from event_participants")).toEqual([{ id: PA }]);
  });

  it("removes a guest", async () => {
    await event(ANN, [{ id: PA, user: ANN }, { id: PB, guest: "Guest" }]);
    expect(await leave(PB)).toBe(true);
    expect(await count("event_participants")).toBe(1);
  });

  it("keeps the person a deleted account's event passed to", async () => {
    await event(ANN, [{ id: PA, user: ANN }, { id: PB, user: BOB }, { id: PC, user: CAN }]);
    await remove(ANN);
    expect(await leave(PB)).toBe(false);
    expect(await count("event_participants", `id = '${PB}'`)).toBe(1);
    expect(await leave(PC)).toBe(true);
  });

  // One connection cannot show the race itself, so this only guards the lock that prevents it.
  it("locks the event before it looks at the creator", async () => {
    const [{ source }] = await rows<{ source: string }>(
      "select pg_get_functiondef('event_participant_delete(uuid)'::regprocedure) as source"
    );
    expect(source).toMatch(/from events[^;]*for update;[\s\S]*created_by/);
  });

  it("still refuses a participant an expense refers to", async () => {
    await event(ANN, [{ id: PA, user: ANN }, { id: PB, user: BOB }]);
    await expense(ANN, PA, [PA, PB], 1000);
    await expect(leave(PB)).rejects.toMatchObject({ code: "23503" });
    expect(await count("event_participants")).toBe(2);
  });

  it("is closed to the public keys", async () => {
    const [grant] = await rows(
      "select has_function_privilege('anon', 'event_participant_delete(uuid)', 'execute') as anon, has_function_privilege('authenticated', 'event_participant_delete(uuid)', 'execute') as authenticated"
    );
    expect(grant).toEqual({ anon: false, authenticated: false });
  });
});
