import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { sameJson } from "./same-json";

// Secret fields are stored encrypted in a column of their own, `<field>_enc`, and the plain column stays
// empty. Reads fall back to the plain column for rows that are not encrypted yet.
type Kind = { type: "text" } | { type: "json" } | { type: "number"; scale: number; max: number; min?: number };

const text: Kind = { type: "text" };
const json: Kind = { type: "json" };
const money: Kind = { type: "number", scale: 2, max: 1e10 };
const minor = (min: number): Kind => ({ type: "number", scale: 0, max: Number.MAX_SAFE_INTEGER + 1, min });

export const SEALED = {
  payments: { name: text, amount: money, bank: text },
  payment_overrides: { amount: money, amounts: json },
  recurring_payments: { name: text, bank: text, amount_changes: json },
  recurring_entries: { amount: money, amounts: json },
  assets: { bank_name: text, amount: { type: "number", scale: 4, max: 1e16, min: 0 } },
  events: { name: text },
  event_participants: { display_name: text },
  event_expenses: { description: text, amount_minor: minor(1) },
  event_expense_shares: { amount_minor: minor(0) },
  event_settlements: { amount_minor: minor(1) },
} as const satisfies Record<string, Record<string, Kind>>;

export type SealedTable = keyof typeof SEALED;
type Row = Record<string, unknown>;

const SUFFIX = "_enc";

/** A value that its column cannot hold. */
export class SealError extends Error {}

/** A stored value that this key cannot read. A missing key is not one: that is a setup error. */
export class UnreadableError extends Error {}

function key(): Buffer {
  const bytes = Buffer.from(process.env.DATA_ENCRYPTION_KEY ?? "", "base64");
  if (bytes.length !== 32) throw new Error("DATA_ENCRYPTION_KEY must be 32 bytes in base64");
  return bytes;
}

/** Tells whether two places hold the same key, without giving anything of the key away. */
export function keyFingerprint(): string {
  return createHmac("sha256", key()).update("key fingerprint").digest("hex");
}

function encrypt(field: string, value: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(field));
  const body = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final(), cipher.getAuthTag()]);
  return `v1.${iv.toString("base64url")}.${body.toString("base64url")}`;
}

function decrypt(field: string, sealed: unknown, id: unknown): unknown {
  const secret = key();
  try {
    const [version, iv, body] = String(sealed).split(".");
    const bytes = Buffer.from(body, "base64url");
    if (version !== "v1" || bytes.length <= 16) throw new Error("not a sealed value");
    const decipher = createDecipheriv("aes-256-gcm", secret, Buffer.from(iv, "base64url"), { authTagLength: 16 });
    decipher.setAAD(Buffer.from(field));
    decipher.setAuthTag(bytes.subarray(-16));
    return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(0, -16)), decipher.final()]).toString("utf8"));
  } catch {
    throw new UnreadableError(`${field} of row ${id ?? "without id"} cannot be decrypted`);
  }
}

// The checks and the rounding a numeric column did.
function toColumn(field: string, kind: Kind, value: unknown): unknown {
  if (kind.type === "json") return value;
  if (kind.type === "text") return String(value);
  const number = typeof value === "number" || (typeof value === "string" && value.trim() !== "") ? Number(value) : NaN;
  // Halves go away from zero, also below it.
  const shifted = Number(`${Math.abs(number)}e${kind.scale}`);
  // Shifting a very large number loses digits, so one that needs no rounding is left alone.
  const exact = Number(number.toFixed(kind.scale)) === number;
  const rounded = exact ? number : Number.isNaN(shifted) ? Number(number.toFixed(kind.scale)) : Number(`${Math.round(shifted)}e-${kind.scale}`) * (number < 0 ? -1 : 1);
  if (!Number.isFinite(rounded) || Math.abs(rounded) >= kind.max || rounded < (kind.min ?? -Infinity)) {
    throw new SealError(`Invalid ${field}`);
  }
  return rounded;
}

/** The row to write: secret fields encrypted, their plain columns emptied, the rest as it is. */
export function seal(table: SealedTable, row: Row): Row {
  const kinds: Record<string, Kind> = SEALED[table];
  const out: Row = {};
  for (const [field, value] of Object.entries(row)) {
    if (!(field in kinds)) out[field] = value;
    else if (value !== undefined) {
      out[field] = null;
      out[field + SUFFIX] = value === null ? null : encrypt(field, toColumn(field, kinds[field], value));
    }
  }
  return out;
}

/** `seal` for values straight from a request: null when a column cannot hold one of them. */
export function sealInput(table: SealedTable, row: Row): Row | null {
  try {
    return seal(table, row);
  } catch (e) {
    if (e instanceof SealError) return null;
    throw e;
  }
}

/** What was read, at any depth, with its secret fields decrypted. */
export function open<T>(data: T): T {
  return openIn(data, undefined);
}

// `parent` names a nested row that was read without its id.
function openIn<T>(data: T, parent: unknown): T {
  if (Array.isArray(data)) return data.map((item) => openIn(item, parent)) as T;
  if (data === null || typeof data !== "object") return data;
  const row = data as Row;
  const id = row.id ?? parent;
  const out: Row = {};
  for (const [name, value] of Object.entries(row)) {
    if (!name.endsWith(SUFFIX)) {
      if (row[name + SUFFIX] == null) out[name] = openIn(value, id);
      continue;
    }
    const field = name.slice(0, -SUFFIX.length);
    if (value != null) out[field] = decrypt(field, value, id);
    else if (!(field in row)) out[field] = null;
  }
  return out as T;
}

/** `open` row by row, for a job over everybody's rows: one that cannot be read is left out and reported. */
export function openEach<T extends { id: string }>(table: SealedTable, rows: T[], errors: string[]): T[] {
  return rows.flatMap((row) => {
    try {
      return [open(row)];
    } catch (e) {
      if (!(e instanceof UnreadableError)) throw e;
      errors.push(`${table} ${row.id}: ${e.message}`);
      return [];
    }
  });
}

interface Filterable {
  eq(column: string, value: string): unknown;
  is(column: string, value: null): unknown;
}

/** Narrows a write to rows where the field has no value. */
export function whereEmpty<Q extends Filterable>(query: Q, field: string): Q {
  return (query.is(field, null) as Q).is(field + SUFFIX, null) as Q;
}

/** Narrows a write to rows whose field still holds what was read. `read` is the row before `open`. */
export function whereUnchanged<Q extends Filterable>(query: Q, field: string, read: object): Q {
  const row = read as Row;
  const sealed = row[field + SUFFIX];
  if (sealed != null) return query.eq(field + SUFFIX, String(sealed)) as Q;
  const plain = query.is(field + SUFFIX, null) as Q;
  const value = row[field];
  return typeof value === "string" ? (plain.eq(field, value) as Q) : sameJson(plain, field, value);
}
