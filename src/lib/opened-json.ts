import { NextResponse } from "next/server";
import { open, UnreadableError } from "./sealed";

/** Answers with a list that was read, decrypted. One that holds an unreadable value is refused as a whole, as a
 * total without that row would be wrong; the log names the row. */
export function openedJson(route: string, data: unknown): NextResponse {
  try {
    return NextResponse.json(open(data));
  } catch (e) {
    if (!(e instanceof UnreadableError)) throw e;
    console.error(`${route}: ${e.message}`);
    return NextResponse.json({ error: "Some records could not be read" }, { status: 500 });
  }
}
