import type { SupabaseClient } from "@supabase/supabase-js";
import { open, seal, SEALED, UnreadableError, whereUnchanged, type SealedTable } from "./sealed";

type Row = Record<string, unknown>;

export type Mode = "seal" | "check" | "clear";

export interface TableReport {
  table: string;
  rows: number;
  plainOnly: number; // values that are not encrypted yet
  both: number; // encrypted, with the plain value still there
  sealed: number; // encrypted only
  written: number;
  problems: string[];
}

const PAGE = 500;
const PARALLEL = 10;
const KEYS: Partial<Record<SealedTable, string[]>> = { event_expense_shares: ["expense_id", "participant_id"] };

// The columns may hold a list's keys in another order than it was written in.
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v
  );

/** "seal" encrypts what is still plain and keeps the plain value, "clear" empties a plain value that its
 * encrypted copy equals, "check" only reads. Each write is dropped when the app changed the value meanwhile. */
export async function encryptTable(db: SupabaseClient, table: SealedTable, mode: Mode): Promise<TableReport> {
  const fields = Object.keys(SEALED[table]);
  const keys = KEYS[table] ?? ["id"];
  const report: TableReport = { table, rows: 0, plainOnly: 0, both: 0, sealed: 0, written: 0, problems: [] };

  async function write(row: Row, field: string, values: Row) {
    let query = db.from(table).update(values);
    for (const key of keys) query = query.eq(key, row[key] as string);
    const { data, error } = await whereUnchanged(query, field, row).select(keys.join(", "));
    if (error) throw new Error(`${table}.${field}: ${error.message}`);
    report.written += data?.length ?? 0;
  }

  async function visit(row: Row, field: string) {
    const plain = row[field];
    const encrypted = row[`${field}_enc`];
    const where = `${table}.${field} ${keys.map((key) => row[key]).join("/")}`;
    if (encrypted == null) {
      if (plain == null) return;
      report.plainOnly++;
      if (mode !== "seal") return;
      const sealed = seal(table, { [field]: plain });
      if (canonical(open(sealed)[field]) !== canonical(plain)) report.problems.push(`${where}: does not survive encryption`);
      else await write(row, field, { [`${field}_enc`]: sealed[`${field}_enc`] });
      return;
    }
    let value: unknown;
    try {
      value = open({ [`${field}_enc`]: encrypted } as Row)[field];
    } catch (e) {
      if (!(e instanceof UnreadableError)) throw e;
      report.problems.push(`${where}: cannot be decrypted`);
      return;
    }
    if (plain == null) {
      report.sealed++;
      return;
    }
    report.both++;
    if (canonical(value) !== canonical(plain)) report.problems.push(`${where}: the two values differ`);
    else if (mode === "clear") await write(row, field, { [field]: null });
  }

  for (let from = 0; ; from += PAGE) {
    let query = db.from(table).select([...keys, ...fields.flatMap((field) => [field, `${field}_enc`])].join(", "));
    for (const key of keys) query = query.order(key);
    const { data, error } = await query.range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    const rows = data as unknown as Row[];
    report.rows += rows.length;
    for (let at = 0; at < rows.length; at += PARALLEL)
      await Promise.all(
        rows.slice(at, at + PARALLEL).map(async (row) => {
          for (const field of fields) await visit(row, field);
        })
      );
    if (rows.length < PAGE) return report;
  }
}
