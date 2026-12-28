import { randomBytes } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { keyFingerprint, open, openEach, seal, sealInput, UnreadableError, whereEmpty, whereUnchanged } from "./sealed";

afterEach(() => vi.unstubAllEnvs());

describe("seal and open", () => {
  it("hides the secret fields, empties the plain columns, and gives the row back", () => {
    const row = { id: "p-1", name: "Kira ödemesi", amount: 1250.5, bank: null, currency: "TRY" };
    const sealed = seal("payments", row);
    expect(sealed).toMatchObject({ id: "p-1", currency: "TRY", name: null, amount: null, bank: null, bank_enc: null });
    expect(JSON.stringify(sealed)).not.toMatch(/Kira|1250/);
    expect(open(sealed)).toEqual(row);
  });

  it("encrypts the same value differently each time", () => {
    expect(seal("events", { name: "Trip" }).name_enc).not.toBe(seal("events", { name: "Trip" }).name_enc);
  });

  it("names no column the row did not name", () => {
    expect(seal("payments", { paid_installments: 2, name: undefined })).toEqual({ paid_installments: 2 });
  });

  it("opens nested rows and lists, and keeps an empty list apart from none", () => {
    const entries = [{ period: "2026-12-01", ...seal("recurring_entries", { amounts: [], amount: null }) }];
    expect(open([{ ...seal("recurring_payments", { name: "Aidat" }), entries, user: { name: "Ann" } }])).toEqual([
      { name: "Aidat", entries: [{ period: "2026-12-01", amounts: [], amount: null }], user: { name: "Ann" } },
    ]);
  });

  it("reads a row that is not encrypted yet, and one whose plain column is gone", () => {
    expect(open({ name: "Kira", name_enc: null })).toEqual({ name: "Kira" });
    expect(open({ bank_enc: null })).toEqual({ bank: null });
    expect(open(null)).toBeNull();
  });

  it("prefers the encrypted value while the plain one is still there, in either order", () => {
    const { name_enc } = seal("events", { name: "New" });
    expect(open({ name: "Old", name_enc })).toEqual({ name: "New" });
    expect(open({ name_enc, name: "Old" })).toEqual({ name: "New" });
  });

  it("refuses a changed text, another field's text, another key, and a missing key", () => {
    const { name_enc } = seal("events", { name: "Trip" }) as { name_enc: string };
    const at = name_enc.length - 5;
    expect(() => open({ name_enc: name_enc.slice(0, at) + (name_enc[at] === "A" ? "B" : "A") + name_enc.slice(at + 1) })).toThrow();
    expect(() => open({ bank_enc: name_enc })).toThrow();
    expect(() => open({ name_enc: "plain" })).toThrow();
    vi.stubEnv("DATA_ENCRYPTION_KEY", randomBytes(32).toString("base64"));
    expect(() => open({ name_enc })).toThrow();
    vi.stubEnv("DATA_ENCRYPTION_KEY", "");
    expect(() => seal("events", { name: "Trip" })).toThrow("DATA_ENCRYPTION_KEY");
  });
});

describe("numbers", () => {
  it.each([
    ["payments", 1.005, 1.01],
    ["payments", "12.5", 12.5],
    ["payments", 0.0000001, 0],
    ["payments", -1.005, -1.01],
    ["payments", -12.344, -12.34],
    ["assets", 5.12345, 5.1235],
    ["assets", 9999999999999, 9999999999999],
    ["assets", 999179278166.2035, 999179278166.2035],
  ] as const)("rounds %s %s to %s as the column did", (table, amount, stored) => {
    expect(open(seal(table, { amount }))).toEqual({ amount: stored });
  });

  it.each([["payments", "abc"], ["payments", ""], ["payments", NaN], ["payments", 1e10], ["payments", {}], ["assets", -1]] as const)(
    "refuses %s %s",
    (table, amount) => expect(sealInput(table, { amount })).toBeNull()
  );

  it("does not hide a missing key as bad input", () => {
    vi.stubEnv("DATA_ENCRYPTION_KEY", "");
    expect(() => sealInput("payments", { amount: 1 })).toThrow("DATA_ENCRYPTION_KEY");
  });
});

describe("openEach", () => {
  it("leaves out and names the row it cannot read, at any depth, and keeps the others", () => {
    const errors: string[] = [];
    const rows = [
      { id: "a", ...seal("recurring_payments", { name: "Rent" }) },
      { id: "b", name_enc: "v1.bad.bad" },
      { id: "c", name: "Dues", entries: [{ amount_enc: "v1.bad.bad" }] },
      { id: "d", name: "Power" },
    ];
    expect(openEach("recurring_payments", rows, errors)).toEqual([{ id: "a", name: "Rent" }, { id: "d", name: "Power" }]);
    expect(errors).toEqual(["recurring_payments b: name of row b cannot be decrypted", "recurring_payments c: amount of row c cannot be decrypted"]);
  });
});

it("keeps the limits of the columns for minor amounts", () => {
  const fits = (table: "event_expenses" | "event_expense_shares" | "event_settlements", amount_minor: number) =>
    sealInput(table, { amount_minor }) !== null;
  expect([fits("event_expenses", 0), fits("event_settlements", 0), fits("event_expense_shares", 0)]).toEqual([false, false, true]);
  expect([fits("event_expenses", Number.MAX_SAFE_INTEGER), fits("event_expenses", 1)]).toEqual([true, true]);
});

it("gives each key a fingerprint of its own", () => {
  const first = keyFingerprint();
  expect(keyFingerprint()).toBe(first);
  vi.stubEnv("DATA_ENCRYPTION_KEY", randomBytes(32).toString("base64"));
  expect(keyFingerprint()).not.toBe(first);
});

describe("an unreadable value", () => {
  it("is named by its field and its row, at any depth", () => {
    expect(() => open([{ id: "p1", overrides: [{ id: "o1", amount_enc: "v1.bad.bad" }] }])).toThrow(
      new UnreadableError("amount of row o1 cannot be decrypted")
    );
    expect(() => open({ amount_enc: "junk" })).toThrow(UnreadableError);
  });

  it("is not what a missing key looks like", () => {
    const row = { id: "a", ...seal("payments", { name: "Rent" }) };
    vi.stubEnv("DATA_ENCRYPTION_KEY", "");
    const errors: string[] = [];
    expect(() => openEach("payments", [row], errors)).toThrow("DATA_ENCRYPTION_KEY must be 32 bytes in base64");
    expect(errors).toEqual([]);
  });
});

describe("guards", () => {
  function filters() {
    const calls: unknown[][] = [];
    const query = { eq: (...a: unknown[]) => (calls.push(["eq", ...a]), query), is: (...a: unknown[]) => (calls.push(["is", ...a]), query) };
    return { query, calls };
  }

  it("compares the encrypted text when there is one, else the plain value", () => {
    const a = filters();
    whereUnchanged(a.query, "amounts", { amounts: null, amounts_enc: "v1.x.y" });
    expect(a.calls).toEqual([["eq", "amounts_enc", "v1.x.y"]]);
    const b = filters();
    whereUnchanged(b.query, "amounts", { amounts: [], amounts_enc: null });
    expect(b.calls).toEqual([["is", "amounts_enc", null], ["eq", "amounts", "[]"]]);
    const c = filters();
    whereUnchanged(c.query, "name", { name: "Kira", name_enc: null });
    expect(c.calls).toEqual([["is", "name_enc", null], ["eq", "name", "Kira"]]);
  });

  it("is empty only when both columns are", () => {
    const { query, calls } = filters();
    whereEmpty(query, "amount");
    expect(calls).toEqual([["is", "amount", null], ["is", "amount_enc", null]]);
  });
});
