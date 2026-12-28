import { NextResponse } from "next/server";
import { open, UnreadableError } from "./sealed";

/** Answers with what was read or written, decrypted. A list with an unreadable value is refused as a whole, as a
 * total without that row would be wrong; the log names the row. */
export function openedJson(route: string, data: unknown, status = 200): NextResponse {
  try {
    return NextResponse.json(open(data), { status });
  } catch (e) {
    if (!(e instanceof UnreadableError)) throw e;
    console.error(`${route}: ${e.message}`);
    return NextResponse.json({ error: "Some records could not be read" }, { status: 500 });
  }
}
