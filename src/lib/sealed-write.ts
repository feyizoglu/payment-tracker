import { open, SEALED } from "./sealed";

const SECRET = new Set(Object.values(SEALED).flatMap((fields) => Object.keys(fields)));

/** For tests: what a write stores, decrypted. Throws when it would store a secret field in plain text. */
export function openWrite<T>(payload: T): T {
  for (const row of [payload].flat() as Record<string, unknown>[])
    for (const [field, value] of Object.entries(row))
      if (SECRET.has(field) && value !== null) throw new Error(`${field} is written in plain text`);
  return open(payload);
}
