import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SEALED } from "./sealed";

// Runs the real schema file in an in-process Postgres.
const schema = readFileSync("supabase-schema.sql", "utf8");
let db: PGlite;

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [ANN, BOB, TRIP, P_ANN, P_GUEST, CASH, GOLD] = [1, 2, 3, 4, 5, 6, 7].map(id);
const rows = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;
const version = async () => Number((await rows<{ v: string }>("select ledger_version as v from events where id = $1", [TRIP]))[0].v);

const addExpense = async () =>
  (
    await rows<{ id: string }>("select event_expense_insert_sealed($1, $2, 'd1', 'a1', 'TRY', $3, '2026-12-25', $4) as id", [
      TRIP, ANN, P_ANN, JSON.stringify([{ participant_id: P_GUEST, amount_minor_enc: "s1" }]),
    ])
  )[0].id;
const settle = (v: number) =>
  rows("select * from event_settlement_insert_sealed($1, $2, $3, $4, 'm1', 'TRY', $5)", [TRIP, ANN, P_GUEST, P_ANN, v]);

beforeAll(async () => {
  db = new PGlite();
  await db.exec("create role anon; create role authenticated;");
  await db.exec(schema);
  // Once more, as on the live database.
  await db.exec(schema);
}, 60_000);

beforeEach(async () => {
  await db.exec("truncate users cascade");
  for (const [user, name] of [[ANN, "ann"], [BOB, "bob"]])
    await db.query("insert into users (id, email, name) values ($1, $2, $3)", [user, `${name}@x.com`, name]);
  await db.query("insert into events (id, name_enc, created_by) values ($1, 'n', $2)", [TRIP, ANN]);
  await db.query("insert into event_participants (id, event_id, user_id) values ($1, $2, $3)", [P_ANN, TRIP, ANN]);
  await db.query("insert into event_participants (id, event_id, display_name_enc) values ($1, $2, 'g')", [P_GUEST, TRIP]);
  for (const [asset, amount] of [[CASH, 100], [GOLD, 5]])
    await db.query("insert into assets (id, user_id, bank_name, currency, amount, checked_at) values ($1, $2, 'B', 'TRY', $3, '2026-01-01')", [asset, ANN, amount]);
});

it("has an encrypted column for every secret field, and lets the plain one be empty", async () => {
  const columns = await rows<{ c: string; nullable: string }>(
    "select table_name || '.' || column_name as c, is_nullable as nullable from information_schema.columns where table_schema = 'public'"
  );
  const nullable = new Map(columns.map((row) => [row.c, row.nullable]));
  for (const [table, fields] of Object.entries(SEALED))
    for (const field of Object.keys(fields)) {
      expect([table, field, nullable.get(`${table}.${field}`)]).toEqual([table, field, "YES"]);
      expect([table, field, nullable.get(`${table}.${field}_enc`)]).toEqual([table, field, "YES"]);
    }
});

it("still refuses a row without a required value, and a participant who is both or neither", async () => {
  await expect(db.query("insert into events (created_by) values ($1)", [ANN])).rejects.toMatchObject({ code: "23514" });
  await expect(
    db.query("insert into payments (user_id, name_enc, start_date, day_of_month, total_installments) values ($1, 'n', '2026-12-25', 25, 1)", [ANN])
  ).rejects.toMatchObject({ code: "23514" });
  await expect(db.query("insert into event_participants (event_id) values ($1)", [TRIP])).rejects.toMatchObject({ code: "23514" });
  await expect(
    db.query("insert into event_participants (event_id, user_id, display_name_enc) values ($1, $2, 'x')", [TRIP, BOB])
  ).rejects.toMatchObject({ code: "23514" });
});

it("keeps the functions of the running version working until the new one is live", async () => {
  await db.query("select event_expense_insert($1, $2, 'Taxi', 100, 'TRY', $3, '2026-12-25', $4)", [
    TRIP, ANN, P_ANN, JSON.stringify([{ participant_id: P_GUEST, amount_minor: 100 }]),
  ]);
  await db.query("select event_settlement_insert($1, $2, $3, $4, 100, 'TRY')", [TRIP, ANN, P_GUEST, P_ANN]);
  await db.query("select assets_check($1, $2)", [ANN, JSON.stringify([{ id: CASH, amount: 1 }])]);
  expect(await version()).toBe(2);
});

describe("expenses", () => {
  it("stores and replaces an expense with its shares, and leaves no plain value behind", async () => {
    const expense = await addExpense();
    await db.query("update event_expenses set description = 'Old', amount_minor = 5 where id = $1", [expense]);
    await db.query("select event_expense_replace_sealed($1, 'd2', 'a2', 'EUR', $2, '2026-12-26', $3)", [
      expense, P_GUEST, JSON.stringify([{ participant_id: P_ANN, amount_minor_enc: "s2" }]),
    ]);
    expect(await rows("select description, description_enc, amount_minor, amount_minor_enc, currency, paid_by from event_expenses")).toEqual([
      { description: null, description_enc: "d2", amount_minor: null, amount_minor_enc: "a2", currency: "EUR", paid_by: P_GUEST },
    ]);
    expect(await rows("select participant_id, amount_minor, amount_minor_enc from event_expense_shares")).toEqual([
      { participant_id: P_ANN, amount_minor: null, amount_minor_enc: "s2" },
    ]);
  });

  it("says when the expense to replace is gone", async () => {
    await expect(
      db.query("select event_expense_replace_sealed($1, 'd', 'a', 'TRY', $2, '2026-12-26', '[]')", [id(99), P_ANN])
    ).rejects.toMatchObject({ code: "P0002" });
  });
});

describe("settlements", () => {
  it("takes a payment at the current version only, so one debt is not paid twice", async () => {
    await addExpense();
    const seen = await version();
    expect(await settle(seen)).toMatchObject([{ amount_minor: null, amount_minor_enc: "m1" }]);
    await expect(settle(seen)).rejects.toMatchObject({ code: "P0410" });
    expect(await rows("select id from event_settlements")).toHaveLength(1);
  });

  it("notices a changed or deleted expense and a deleted payment", async () => {
    const seen = [await version()];
    const expense = await addExpense();
    seen.push(await version());
    const [{ id: payment }] = await settle(seen[1]);
    seen.push(await version());
    await db.query("select event_settlement_delete($1)", [payment]);
    seen.push(await version());
    await db.query("select event_expense_delete($1)", [expense]);
    seen.push(await version());
    expect(new Set(seen).size).toBe(5);
    expect(await rows("select id from event_expenses union all select id from event_settlements")).toEqual([]);
  });

  it("does not call a balance out of date for a change that leaves it alone", async () => {
    const expense = await addExpense();
    await settle(await version());
    const before = await version();
    await db.query("update event_expenses set created_by = null, description_enc = 'd2' where id = $1", [expense]);
    await db.query("update event_settlements set created_by = null");
    expect(await version()).toBe(before);
    await db.query("update event_expenses set currency = 'EUR' where id = $1", [expense]);
    await db.query("update event_settlements set amount_minor_enc = 'm2'");
    expect(await version()).toBe(before + 2);
  });

  it("refuses an event that is gone, and lets one with expenses be deleted", async () => {
    await addExpense();
    await db.query("delete from events where id = $1", [TRIP]);
    expect(await rows("select id from event_expenses")).toEqual([]);
    await expect(settle(1)).rejects.toMatchObject({ code: "P0410" });
  });
});

describe("assets_check_sealed", () => {
  const save = (user: string, items: object[]) => db.query("select assets_check_sealed($1, $2)", [user, JSON.stringify(items)]);
  const state = () =>
    rows("select amount::float as amount, amount_enc, checked_at > now() - interval '1 minute' as fresh from assets order by id");

  it("moves a changed amount to the encrypted column and only stamps the others", async () => {
    await save(ANN, [{ id: CASH, amount_enc: "x" }, { id: GOLD }]);
    expect(await state()).toEqual([
      { amount: null, amount_enc: "x", fresh: true },
      { amount: 5, amount_enc: null, fresh: true },
    ]);
  });

  it("changes nothing when an asset is somebody else's", async () => {
    await expect(save(BOB, [{ id: CASH, amount_enc: "x" }])).rejects.toMatchObject({ code: "P0404" });
    expect(await state()).toMatchObject([{ amount: 100, fresh: false }, { amount: 5, fresh: false }]);
  });
});

it("turns a deleted account into a guest beside encrypted rows", async () => {
  await db.query("insert into event_participants (event_id, user_id) values ($1, $2)", [TRIP, BOB]);
  await addExpense();
  await db.query("select account_delete($1, 'Deleted user')", [ANN]);
  expect(await rows("select display_name, display_name_enc from event_participants where id = $1", [P_ANN])).toEqual([
    { display_name: "Deleted user", display_name_enc: null },
  ]);
});

it("closes every new function to the public keys", async () => {
  expect(
    await rows(
      "select proname from pg_proc where (proname like '%_sealed' or proname in ('event_ledger_changed', 'event_expense_delete', 'event_settlement_delete')) and (has_function_privilege('anon', oid, 'execute') or has_function_privilege('authenticated', oid, 'execute'))"
    )
  ).toEqual([]);
});
