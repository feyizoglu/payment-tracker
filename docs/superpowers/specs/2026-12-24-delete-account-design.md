# Delete my account

## Problem

An account can only be deleted by hand after an email. A plain delete of the `users` row also
removes the teams and events that person created, with everybody's records in them, and fails for
somebody who added an expense to another person's event.

## Decision (owner, 2026-12-24)

People delete their own account in the web and mobile apps. Teams and events pass to a remaining
person instead of disappearing.

## What happens to the data

| Data | Result |
|---|---|
| Own payments, recurring entries, assets, words, push registrations | deleted, also inside teams |
| Team with other members | stays; when no owner is left, the member who joined first becomes owner |
| Team with no other member | deleted |
| Event the person created | passes to the earliest participant who has an account; deleted when there is none |
| Expenses, shares and settlements in events that stay | stay, so nobody's balance changes |
| The person in those events | a nameless guest "Deleted user" / "Silinen kullanıcı"; removed when no record refers to them |

## Design

- One Postgres function, `account_delete(p_user, p_label)`, does all of it in one transaction.
- `created_by` of expenses and settlements becomes nullable: nothing reads it for permissions.
- `DELETE /api/users/me` with `{ lang }` calls it for the signed-in person only. An account that is
  already gone counts as deleted.
- Web: "Delete my account" and "Privacy Policy" at the end of the account menu. Mobile: the same
  two, under Sign out in Settings.
- The dialog says what is deleted, and its button works only after the word DELETE / SİL is typed.
  Letter case and the dotted or dotless Turkish i do not matter. A failure keeps the dialog open
  with an error. A success signs out.
- Signing in again with the same Google account opens a new, empty account.
- Other devices: a browser's session ends at its next read, and a phone signs out at its next start
  (`account_gone` from `GET /api/users/me`).
- Deletions run one at a time (advisory lock), so two people who share a team can delete together.
- The privacy policy describes the above and keeps the email address as a second way.

## Approaches

- **Database function (chosen):** all or nothing.
- Step-by-step deletes from the route: can stop halfway and leave a team without an owner.
- Marking the account as deleted: keeps the data, so it is not a deletion.

## Not included

Sign in with Apple, leaving a team, choosing the new owner, exporting data.

## Release

The owner runs the new SQL in Supabase before the merge. The mobile part needs no new build.
