// Encrypts the rows written before encryption. Usage, in this order:
//   npx tsx@4.23.15 --env-file=.env.local scripts/encrypt-data.ts seal    encrypts, keeps the plain values
//   npx tsx@4.23.15 --env-file=.env.local scripts/encrypt-data.ts check   reads and compares, writes nothing
//   npx tsx@4.23.15 --env-file=.env.local scripts/encrypt-data.ts clear   empties the plain values; no way back
// Needs NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and DATA_ENCRYPTION_KEY, the same key as in Vercel.
import { createClient } from "@supabase/supabase-js";
import { encryptTable, type Mode } from "../src/lib/encrypt-rows";
import { SEALED, type SealedTable } from "../src/lib/sealed";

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
    const reports = [];
    for (const table of Object.keys(SEALED) as SealedTable[]) reports.push(await encryptTable(db, table, what));
    return reports;
  };
  // Nothing is emptied while a single value is unreadable, different or not encrypted.
  if (mode === "clear") {
    const unready = (await run("check")).filter((report) => report.problems.length || report.plainOnly);
    if (unready.length) {
      for (const { table, plainOnly, problems } of unready) console.error(table, { plainOnly }, problems.join("\n"));
      throw new Error("Not ready: run seal and check first");
    }
  }
  const reports = await run(mode);
  console.table(reports.map(({ problems, ...counts }) => ({ ...counts, problems: problems.length })));
  const problems = reports.flatMap((report) => report.problems);
  if (problems.length) throw new Error(problems.join("\n"));
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
