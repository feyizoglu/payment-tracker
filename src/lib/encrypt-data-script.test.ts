import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TableReport } from "./encrypt-rows";
import { keyFingerprint, SEALED, type SealedTable } from "./sealed";

const db = vi.hoisted(() => ({}));
const encryptTable = vi.hoisted(() => vi.fn());
const createClient = vi.hoisted(() => vi.fn(() => db));

vi.mock("@supabase/supabase-js", () => ({ createClient }));
vi.mock("./encrypt-rows", () => ({ encryptTable }));

const tables = Object.keys(SEALED) as SealedTable[];
const argv = process.argv;
const exit = vi.fn();
const printed = vi.fn();
const fetched = vi.fn();

let reported: Partial<Record<SealedTable, Partial<TableReport>>>;

async function run(mode: string) {
  process.argv = ["node", "encrypt-data.ts", mode];
  await import("../../scripts/encrypt-data");
  await vi.waitFor(() => expect(printed.mock.calls.length + exit.mock.calls.length).toBeGreaterThan(0));
  await new Promise((done) => setTimeout(done));
}
const calls = () => encryptTable.mock.calls.map(([, table, mode]) => [table, mode]);
const all = (mode: string) => tables.map((table) => [table, mode]);

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  reported = {};
  encryptTable.mockImplementation(async (_db: unknown, table: SealedTable) => ({
    table, rows: 1, plainOnly: 0, both: 0, sealed: 1, written: 0, problems: [], ...reported[table],
  }));
  fetched.mockImplementation(async () => Response.json({ fingerprint: keyFingerprint() }));
  vi.stubGlobal("fetch", fetched);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://localhost:54321");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test");
  vi.spyOn(process, "exit").mockImplementation(exit as never);
  vi.spyOn(console, "table").mockImplementation(printed);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  process.argv = argv;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the encrypt-data script", () => {
  it("seals every table once after a check, also with plain values left", async () => {
    reported = { payments: { plainOnly: 3 } };
    await run("seal");
    expect(calls()).toEqual([...all("check"), ...all("seal")]);
    expect(encryptTable.mock.calls[0][0]).toBe(db);
    expect(exit).not.toHaveBeenCalled();
  });

  it("seals nothing when one value cannot be read with this key", async () => {
    reported = { events: { problems: ["cannot be decrypted"] } };
    await run("seal");
    expect(calls()).toEqual(all("check"));
    expect(exit.mock.calls).toEqual([[1]]);
  });

  describe.each(["seal", "clear"])("%s, when the app's key is not proven", (mode) => {
    it.each([
      ["another key", () => Response.json({ fingerprint: "other" }), "has another DATA_ENCRYPTION_KEY"],
      ["no answer to the check", () => new Response("", { status: 404 }), "answered 404 to the key check"],
    ])("touches no table: %s", async (_name, answer, message) => {
      fetched.mockImplementation(async () => answer());
      await run(mode);
      expect(encryptTable).not.toHaveBeenCalled();
      expect(console.error).toHaveBeenCalledWith(expect.stringContaining(message));
      expect(exit.mock.calls).toEqual([[1]]);
    });
  });

  it("asks the deployed app for its key, or the one at APP_URL", async () => {
    await run("seal");
    vi.stubEnv("APP_URL", "http://localhost:3000");
    vi.resetModules();
    await run("seal");
    expect(fetched.mock.calls.map(([url]) => url)).toEqual([
      "https://payment-tracker-green.vercel.app/api/key-check",
      "http://localhost:3000/api/key-check",
    ]);
  });

  it("fails a check that finds a value that is not encrypted", async () => {
    reported = { assets: { plainOnly: 2 } };
    await run("check");
    expect(console.error).toHaveBeenCalledWith("assets: 2 values are not encrypted, run seal");
    expect(exit.mock.calls).toEqual([[1]]);
  });

  it("says so when the clear left a value that is not encrypted", async () => {
    let checks = 0;
    encryptTable.mockImplementation(async (_db: unknown, table: SealedTable, mode: string) => {
      if (mode === "check" && table === "assets") checks++;
      return { table, rows: 1, plainOnly: table === "assets" && checks > 1 ? 1 : 0, both: 0, sealed: 1, written: 0, problems: [] };
    });
    await run("clear");
    expect(console.error).toHaveBeenCalledWith("assets: 1 values are not encrypted, run seal");
    expect(exit.mock.calls).toEqual([[1]]);
  });

  it("says when a plain value is left after a clear", async () => {
    reported = { assets: { both: 1 } };
    await run("clear");
    expect(calls()).toEqual([...all("check"), ...all("clear"), ...all("check")]);
    expect(console.error).toHaveBeenCalledWith("Plain values are left in assets: run clear again");
    expect(exit.mock.calls).toEqual([[1]]);
  });

  it("fails a check that finds a problem, and prints it", async () => {
    reported = { assets: { problems: ["assets.amount a: the two values differ"] } };
    await run("check");
    expect(calls()).toEqual(all("check"));
    expect(console.error).toHaveBeenCalledWith("assets.amount a: the two values differ");
    expect(exit.mock.calls).toEqual([[1]]);
  });

  it("clears every table after a check of all of them finds nothing", async () => {
    await run("clear");
    expect(calls()).toEqual([...all("check"), ...all("clear"), ...all("check")]);
    expect(exit).not.toHaveBeenCalled();
  });

  describe.each(tables)("with %s not ready", (table) => {
    it.each([
      ["a problem", { problems: ["cannot be decrypted"] }],
      ["a value that is not encrypted", { plainOnly: 1 }],
    ])("clears nothing at all because of %s", async (_name, report) => {
      reported = { [table]: report };
      await run("clear");
      expect(calls()).toEqual(all("check"));
      expect(exit.mock.calls).toEqual([[1]]);
    });
  });

  it.each([
    ["an unknown mode", "wipe", {}],
    ["no URL", "seal", { NEXT_PUBLIC_SUPABASE_URL: "" }],
    ["no key", "seal", { SUPABASE_SERVICE_ROLE_KEY: "" }],
  ])("touches no table with %s", async (_name, mode, env) => {
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    await run(mode);
    expect(encryptTable).not.toHaveBeenCalled();
    expect(exit.mock.calls).toEqual([[1]]);
  });
});
