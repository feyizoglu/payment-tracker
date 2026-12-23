import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync("supabase-schema.sql", "utf8").replace(/--.*$/gm, "");
const names = (pattern: RegExp) => [...sql.matchAll(pattern)].map((match) => match[1]).sort();

describe("supabase-schema.sql", () => {
  it("turns row level security on for every table", () => {
    const tables = names(/create table (?:if not exists )?(\w+)/gi);
    expect(tables).toContain("payments");
    expect(names(/alter table (\w+) enable row level security/gi)).toEqual(tables);
  });

  it("gives no policy, so the public anon key reaches no row", () => {
    expect(sql).not.toMatch(/create policy/i);
  });
});
