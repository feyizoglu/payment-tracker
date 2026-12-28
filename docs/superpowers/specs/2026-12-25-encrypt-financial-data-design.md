# Encrypt financial data in the database

## Problem

Friends of the owner will use the app. The owner runs the Supabase project and sees everybody's payments and
savings there in plain text, and does not want to.

## Decision (owner, 2026-12-25)

The server encrypts each secret field before it writes it. The key is in Vercel only, never in the database.
The database panel, a dump and a backup then show no amounts or names. This is not end-to-end encryption: whoever
holds the key can still decrypt, and the privacy page says so.

## Scope

- Secret: name, amount and bank of payments and recurring payments, their monthly amounts and per-month amounts;
  bank name and amount of assets; name of an event, guest names, expense descriptions and amounts, shares, settlements.
- Open, because the server filters or joins on them or they are not financial: users, teams, dates, paid state,
  currency, vocabulary words.
- Emptiness of a field stays visible.

## Design

- A secret column `x` gets a text column `x_enc` with `v1.<iv>.<ciphertext and tag>` (AES-256-GCM, random IV, the field
  name as additional data). The key is `DATA_ENCRYPTION_KEY`, 32 bytes in base64.
- `src/lib/sealed.ts`: `seal(table, row)` for a write, `open(data)` for anything read. `open` finds `x_enc` at any depth,
  returns it as `x`, and falls back to the plain column. The API therefore answers as before and phones need no update.
- A sealed write empties the plain column in the same statement.
- The database no longer sees values, so `seal` does its checks: numbers, their range and their rounding.
- "Only if unchanged" writes compare the ciphertext that was read, as each encryption gives another text.
- A settlement may not exceed the debt. SQL cannot add up ciphertext, so the server does. `events.ledger_version` goes up
  with every expense and settlement (trigger); the insert locks the event and is refused when the version is not the
  one the balance was computed from. The server then tries again.

## Rollout

1. Backup. 2. `supabase-schema.sql` (only adds; the running code keeps working). 3. Key in Vercel. 4. Deploy.
5. Add a payment in the deployed app: the script takes its key for the app's key only when it can read that value.
6. `scripts/encrypt-data.ts seal`: fills `x_enc`, keeps the plain value. 7. `check`. 8. `clear`: empties the plain
columns, only after the owner's yes. Dropping the empty columns and the old functions is a later change.

After step 4 the previous version of the code cannot read new rows, so problems are fixed forward.

## Limits

- Encryption hides values from someone who reads the database. Someone who can also write to it could copy one
  row's encrypted value into another row unnoticed.
- A lost key loses the data. The owner keeps a copy in a password manager.
- Supabase backups from before `clear` hold plain text until they expire.
- Reminder pushes carry payment names and amounts through Expo and the browsers' push services.
- Reminder emails are gone (owner, 2026-12-25): Resend kept them readable, and the app sends notifications. Someone
  with notifications off gets no reminder.

## Approaches

- One encrypted blob per row: hides more, but each small edit rewrites the whole blob and two edits can lose one.
- Supabase Vault or pgcrypto: the panel can decrypt, or the key travels in SQL.
- End-to-end: a lost passphrase loses the data, and teams need key sharing. Rejected for a few friends.
- Deterministic encryption: easier filters, but equal amounts would look equal.
