import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

// Runs the real schema file in an in-process Postgres.
const schema = readFileSync("supabase-schema.sql", "utf8");
let db: PGlite;

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [ANN, BOB, CASH, GOLD, BOBS] = [1, 2, 11, 12, 13].map(id);

const rows = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;
const save = (user: string, items: { id: string; amount?: number }[]) =>
  db.query("select assets_check($1, $2)", [user, JSON.stringify(items)]);
const state = () =>
  rows("select id, amount::float as amount, checked_at > now() - interval '1 minute' as fresh from assets order by id");

beforeAll(async () => {
  db = new PGlite();
  await db.exec("create role anon; create role authenticated;");
  await db.exec(schema);
}, 60_000);

beforeEach(async () => {
  await db.exec("truncate users cascade");
  for (const [user, name] of [[ANN, "ann"], [BOB, "bob"]])
    await db.query("insert into users (id, email, name) values ($1, $2, $3)", [user, `${name}@x.com`, name]);
  for (const [asset, user, amount] of [[CASH, ANN, 100], [GOLD, ANN, 5.123], [BOBS, BOB, 7]])
    await db.query(
      "insert into assets (id, user_id, bank_name, currency, amount, checked_at) values ($1, $2, 'Bank', 'TRY', $3, '2026-01-01')",
      [asset, user, amount]
    );
});

describe("assets_check", () => {
  it("stores the changed amounts and stamps every row it was given", async () => {
    await save(ANN, [{ id: CASH, amount: 0 }, { id: GOLD }]);
    expect(await state()).toEqual([
      { id: CASH, amount: 0, fresh: true },
      { id: GOLD, amount: 5.123, fresh: true },
      { id: BOBS, amount: 7, fresh: false },
    ]);
  });

  it.each([
    ["somebody else's", BOBS],
    ["deleted", id(99)],
  ])("changes nothing when one asset is %s", async (_name, other) => {
    await expect(save(ANN, [{ id: CASH, amount: 1 }, { id: other, amount: 1 }])).rejects.toMatchObject({ code: "P0404" });
    expect(await state()).toEqual([
      { id: CASH, amount: 100, fresh: false },
      { id: GOLD, amount: 5.123, fresh: false },
      { id: BOBS, amount: 7, fresh: false },
    ]);
  });

  it("is closed to the public keys", async () => {
    const [grant] = await rows(
      "select has_function_privilege('anon', 'assets_check(uuid, jsonb)', 'execute') as anon, has_function_privilege('authenticated', 'assets_check(uuid, jsonb)', 'execute') as authenticated"
    );
    expect(grant).toEqual({ anon: false, authenticated: false });
  });
});

describe("assets.checked_at", () => {
  it("is now for a new asset", async () => {
    await db.query("insert into assets (user_id, bank_name, currency, amount) values ($1, 'New', 'TRY', 1)", [ANN]);
    expect(await rows("select checked_at is not null as set from assets where bank_name = 'New'")).toEqual([{ set: true }]);
  });

  it("stays unknown for an asset from before the column", async () => {
    await db.exec("alter table assets drop column checked_at");
    await db.exec(schema);
    expect(await rows("select distinct checked_at from assets")).toEqual([{ checked_at: null }]);
  }, 60_000);
});
