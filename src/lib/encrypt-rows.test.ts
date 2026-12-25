import { beforeEach, describe, expect, it } from "vitest";
import { encryptTable, type Mode } from "./encrypt-rows";
import { open, seal } from "./sealed";

type Row = Record<string, unknown>;
let rows: Row[];
let beforeWrite: () => void;

// One table in memory, with the calls the script makes.
const db = {
  from: () => ({
    select: () => {
      const query = {
        order: () => query,
        range: async (from: number, to: number) => ({ data: structuredClone(rows.slice(from, to + 1)), error: null }),
      };
      return query;
    },
    update: (values: Row) => {
      const tests: ((row: Row) => boolean)[] = [];
      const text = (v: unknown) => (typeof v === "object" ? JSON.stringify(v) : String(v));
      const query = {
        eq: (column: string, value: unknown) => (tests.push((row) => row[column] != null && text(row[column]) === String(value)), query),
        is: (column: string) => (tests.push((row) => row[column] == null), query),
        select: async () => {
          beforeWrite();
          const hit = rows.filter((row) => tests.every((test) => test(row)));
          for (const row of hit) Object.assign(row, values);
          return { data: hit, error: null };
        },
      };
      return query;
    },
  }),
};
const run = (mode: Mode) => encryptTable(db as never, "recurring_entries", mode);
const amounts = [{ currency: "TRY", amount: 900 }];

beforeEach(() => {
  beforeWrite = () => undefined;
  rows = [
    { id: "a", amount: 12.5, amount_enc: null, amounts: null, amounts_enc: null },
    { id: "b", amount: null, amount_enc: null, amounts, amounts_enc: null },
    { id: "c", ...seal("recurring_entries", { amount: 7, amounts: [] }) },
  ];
});

describe("encryptTable", () => {
  it("encrypts, then checks, then empties the plain values, and the app reads the same all along", async () => {
    const before = open(rows);
    expect(await run("seal")).toMatchObject({ rows: 3, plainOnly: 2, sealed: 2, written: 2, problems: [] });
    expect(rows[0]).toMatchObject({ amount: 12.5, amount_enc: expect.stringMatching(/^v1\./) });
    expect(open(rows)).toEqual(before);
    expect(await run("check")).toMatchObject({ plainOnly: 0, both: 2, sealed: 2, written: 0, problems: [] });
    expect(await run("clear")).toMatchObject({ both: 2, written: 2, problems: [] });
    expect(rows.every((row) => row.amount === null && row.amounts === null)).toBe(true);
    expect(open(rows)).toEqual(before);
    expect(await run("seal")).toMatchObject({ written: 0 });
  });

  it("takes a list whose keys the database put in another order", async () => {
    rows = [{ id: "b", amount: null, amount_enc: null, amounts: [{ amount: 900, currency: "TRY" }], ...{ amounts_enc: seal("recurring_entries", { amounts }).amounts_enc } }];
    expect(await run("check")).toMatchObject({ both: 1, problems: [] });
  });

  it("does not touch a value the app changed since the read", async () => {
    beforeWrite = () => Object.assign(rows[0], seal("recurring_entries", { amount: 99 }));
    await run("seal");
    expect(open(rows[0])).toMatchObject({ amount: 99 });
    expect(rows[0].amount).toBeNull();
  });

  it("reports two values that differ, and one that cannot be decrypted, and empties neither", async () => {
    rows = [
      { id: "a", amount: 5, amount_enc: seal("recurring_entries", { amount: 6 }).amount_enc, amounts: null, amounts_enc: null },
      { id: "b", amount: 5, amount_enc: "v1.bad.bad", amounts: null, amounts_enc: null },
    ];
    const { problems, written } = await run("clear");
    expect(problems.sort()).toEqual(["recurring_entries.amount a: the two values differ", "recurring_entries.amount b: cannot be decrypted"]);
    expect(written).toBe(0);
    expect(rows.map((row) => row.amount)).toEqual([5, 5]);
  });

  it("goes on after the first page", async () => {
    rows = Array.from({ length: 501 }, (_, n) => ({ id: String(n), amount: n, amount_enc: null, amounts: null, amounts_enc: null }));
    expect(await run("seal")).toMatchObject({ rows: 501, written: 501 });
  });
});
