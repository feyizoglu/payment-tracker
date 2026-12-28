// Encrypts the rows written before encryption. First take a backup, run supabase-schema.sql, put the key in
// Vercel and deploy: the version before encryption would go on changing only the plain values. Pick a quiet moment;
// if a run stops half-way, or beside somebody's edit, run the same command again.
//   npx tsx@4.23.15 --env-file=.env.local scripts/encrypt-data.ts seal    encrypts, keeps the plain values
//   npx tsx@4.23.15 --env-file=.env.local scripts/encrypt-data.ts check   reads and compares, writes nothing
//   npx tsx@4.23.15 --env-file=.env.local scripts/encrypt-data.ts clear   empties the plain values; no way back
// Needs NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and DATA_ENCRYPTION_KEY. seal and clear stop unless the
// deployed app, at APP_URL or the address below, has the same key.
import { createClient } from "@supabase/supabase-js";
import { encryptTable, type Mode, type TableReport } from "../src/lib/encrypt-rows";
import { keyFingerprint, SEALED, type SealedTable } from "../src/lib/sealed";

const APP_URL = process.env.APP_URL ?? "https://payment-tracker-green.vercel.app";

async function requireAppKey() {
  const res = await fetch(`${APP_URL}/api/key-check`, { redirect: "error" });
  if (!res.ok) throw new Error(`${APP_URL} answered ${res.status} to the key check: is this version deployed, with its key?`);
  const { fingerprint } = await res.json();
  if (fingerprint !== keyFingerprint()) throw new Error(`${APP_URL} has another DATA_ENCRYPTION_KEY than this script. Nothing was written.`);
}

async function main() {
  const mode = process.argv[2] as Mode;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!["seal", "check", "clear"].includes(mode) || !url || !key) {
    throw new Error("usage: npx tsx@4.23.15 --env-file=.env.local scripts/encrypt-data.ts seal|check|clear");
  }
  // Node 20 has no WebSocket, and the client asks for one although nothing here uses it.
  const db = createClient(url, key, { realtime: { transport: class {} as never } });
  const run = async (what: Mode) => {
    const reports: TableReport[] = [];
    for (const table of Object.keys(SEALED) as SealedTable[]) reports.push(await encryptTable(db, table, what));
    return reports;
  };
  const failOn = (reports: TableReport[], allowPlain: boolean) => {
    const problems = reports.flatMap(({ table, plainOnly, problems }) =>
      plainOnly && !allowPlain ? [...problems, `${table}: ${plainOnly} values are not encrypted, run seal`] : problems
    );
    if (problems.length) throw new Error(problems.join("\n"));
  };

  // Nothing is written while a single value is unreadable or different, and nothing emptied while one is plain.
  if (mode !== "check") {
    await requireAppKey();
    failOn(await run("check"), mode === "seal");
  }
  const reports = await run(mode);
  console.table(reports.map(({ problems, ...counts }) => ({ ...counts, problems: problems.length })));
  failOn(reports, mode === "seal");
  // A row that moved between two pages meanwhile would have been missed.
  if (mode === "clear") {
    const after = await run("check");
    failOn(after, false);
    const left = after.filter((report) => report.both);
    if (left.length) throw new Error(`Plain values are left in ${left.map((report) => report.table).join(", ")}: run clear again`);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
