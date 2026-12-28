import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encryptTable, type Mode } from "./encrypt-rows";
import { open, seal } from "./sealed";

type Row = Record<string, unknown>;
let rows: Row[];
let beforeWrite: () => void;
let readError: { message: string } | null;
let writeError: { message: string } | null;
let matched: [string, unknown][];
let pages: { columns: string[]; order: string[] }[];

// One table in memory, with the calls the script makes.
const db = {
  from: () => ({
    select: (columns: string) => {
      const page = { columns: columns.split(", "), order: [] as string[] };
      pages.push(page);
      const query = {
        order: (column: string) => (page.order.push(column), query),
        range: async (from: number, to: number) => ({ data: readError ? null : structuredClone(rows.slice(from, to + 1)), error: readError }),
      };
      return query;
    },
    update: (values: Row) => {
      const tests: ((row: Row) => boolean)[] = [];
      const text = (v: unknown) => (typeof v === "object" ? JSON.stringify(v) : String(v));
      const query = {
        eq: (column: string, value: unknown) => (matched.push([column, value]), tests.push((row) => row[column] != null && text(row[column]) === String(value)), query),
        is: (column: string) => (tests.push((row) => row[column] == null), query),
        select: async () => {
          if (writeError) return { data: null, error: writeError };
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
  readError = null;
  writeError = null;
  matched = [];
  pages = [];
  rows = [
    { id: "a", amount: 12.5, amount_enc: null, amounts: null, amounts_enc: null },
    { id: "b", amount: null, amount_enc: null, amounts, amounts_enc: null },
    { id: "c", ...seal("recurring_entries", { amount: 7, amounts: [] }) },
  ];
});

afterEach(() => vi.unstubAllEnvs());

describe("encryptTable", () => {
  it("names a missing key instead of calling every value unreadable", async () => {
    vi.stubEnv("DATA_ENCRYPTION_KEY", "");
    await expect(run("check")).rejects.toThrow("DATA_ENCRYPTION_KEY");
  });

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

  it.each(["check", "clear"] as const)("%s counts the values that are not encrypted yet, and writes none of them", async (mode) => {
    const before = structuredClone(rows);
    expect(await run(mode)).toMatchObject({ plainOnly: 2, written: 0 });
    expect(rows).toEqual(before);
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

  it("writes nothing for a value that would not come back the same", async () => {
    rows = [{ id: "a", bank_name: null, bank_name_enc: null, amount: 5.12345, amount_enc: null }];
    expect(await encryptTable(db as never, "assets", "seal")).toMatchObject({ written: 0, problems: ["assets.amount a: does not survive encryption"] });
    expect(rows[0].amount_enc).toBeNull();
  });

  it("finds a share by its expense and its participant, and keeps each one's amount", async () => {
    rows = [
      { expense_id: "x1", participant_id: "p1", amount_minor: 100, amount_minor_enc: null },
      { expense_id: "x1", participant_id: "p2", amount_minor: 250, amount_minor_enc: null },
    ];
    expect(await encryptTable(db as never, "event_expense_shares", "seal")).toMatchObject({ rows: 2, written: 2, problems: [] });
    expect(rows.map((row) => open({ amount_minor_enc: row.amount_minor_enc }))).toEqual([{ amount_minor: 100 }, { amount_minor: 250 }]);
    expect(matched).toEqual([
      ["expense_id", "x1"], ["participant_id", "p1"], ["amount_minor", "100"],
      ["expense_id", "x1"], ["participant_id", "p2"], ["amount_minor", "250"],
    ]);
  });

  it("names the table when a page cannot be read", async () => {
    readError = { message: "timeout" };
    await expect(run("check")).rejects.toThrow(new Error("recurring_entries: timeout"));
  });

  it("names the table and the field when a value cannot be written", async () => {
    rows = [rows[0]];
    writeError = { message: "denied" };
    await expect(run("seal")).rejects.toThrow(new Error("recurring_entries.amount: denied"));
  });

  it("goes on after the first page", async () => {
    rows = Array.from({ length: 501 }, (_, n) => ({ id: String(n), amount: n, amount_enc: null, amounts: null, amounts_enc: null }));
    expect(await run("seal")).toMatchObject({ rows: 501, written: 501 });
  });

  it.each([
    ["recurring_entries", ["id", "amount", "amount_enc", "amounts", "amounts_enc"]],
    ["event_expense_shares", ["expense_id", "participant_id", "amount_minor", "amount_minor_enc"]],
  ] as const)("reads the keys of %s, and each field with its encrypted column", async (table, columns) => {
    rows = [];
    await encryptTable(db as never, table, "check");
    expect(pages.map((page) => page.columns)).toEqual([columns]);
  });

  it.each([
    ["recurring_entries", ["id"]],
    ["event_expense_shares", ["expense_id", "participant_id"]],
  ] as const)("orders every page of %s by its whole key", async (table, keys) => {
    rows = Array.from({ length: 501 }, () => ({}));
    await encryptTable(db as never, table, "check");
    expect(pages.map((page) => page.order)).toEqual([keys, keys]);
  });
});
