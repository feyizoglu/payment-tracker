# Quick asset update

## Problem

Asset amounts are typed by hand, one dialog at a time, and nothing says how old an amount is.
Reading them from the banks is not an option: account access needs a payment licence, and bank apps
block screenshots.

## Decision (owner, 2026-12-24)

One screen to update all own amounts, a date on every asset, and a reminder on the 1st and the 15th
of each month at 21:00 Turkish time.

## Rules

- The screen lists only the signed-in person's own assets, grouped by bank, also those in a team.
- Saving stamps every listed asset as checked now, changed or not: the date means "last looked at".
- All rows are saved or none. An empty or unreadable amount stops the save and marks its row. 0 is allowed.
- An untouched row sends no amount, so it cannot overwrite a change made elsewhere.
- If an asset was deleted meanwhile, nothing is saved; the list reloads and the typed amounts stay.
- The Assets page shows the date too. Assets from before this change have none until their first save.
- A button under the list opens the usual add form for a new bank or asset (owner, 2026-12-24). The new asset is
  saved at once and joins the list; amounts typed so far stay. It offers teams
  but not their members, whose assets this screen does not list.
- The Economy PIN covers the new screen and is asked once, not again when coming from the Assets page.
- The reminder names no bank and no amount. It skips people without assets and people whose assets
  were all checked in the last 7 days. A tap opens the new screen.

## Design

- `assets.checked_at timestamptz`, null for old rows, `now()` for new ones; the single edit sets it too,
  but not when a team owner adds or edits an asset for a member.
- `assets_check(p_user, p_items)` updates all rows in one statement and raises `P0404` when one is
  missing or not the person's own. Revoked from the public keys.
- `PATCH /api/assets` with `{ items: [{ id, amount? }] }`: 204, 400 for a bad body, 409 when the list changed.
- Web `/economy/update`, mobile `/asset-check`; shared logic in `shared/asset-check.ts`.
- Cron `/api/cron/send-assets-reminders`, `0 18 1,15 * *` (UTC).

## Approaches

- Chosen: a screen of its own. A reminder can open it, and it fits a phone.
- Editing inside the Assets table: too narrow on a phone, nothing for the reminder to open.
- Saving each row on its own: simpler, but a lost connection leaves half of the amounts old.

## Release order

Run the SQL in Supabase first: merging to `main` deploys, and the existing single edit writes
`checked_at` too. Then merge, then publish the mobile update.
