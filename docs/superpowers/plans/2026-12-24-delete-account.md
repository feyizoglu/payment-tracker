# Delete my account Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** People delete their own account on web and mobile without taking other people's records with them.

**Architecture:** A Postgres function does the handover and the delete in one transaction. A thin route calls it for the signed-in user. Each app has a dialog that asks for a typed word and then signs out.

**Tech Stack:** Supabase Postgres, Next.js route handlers, React, Expo, vitest, PGlite (new dev dependency, so the SQL runs for real in tests).

**Spec:** `docs/superpowers/specs/2026-12-24-delete-account-design.md`

## Global Constraints

- Conventional commits, no ticket keys, no attribution lines.
- No new native module in `mobile/`: the change ships as an EAS update.
- Labels: "Deleted user" / "Silinen kullanıcı". Words: `DELETE` / `SİL`. Turkish copy says "takım".

## Review Focus

- Two members of one team delete at the same time: the team never ends without an owner (row locks, Task 1).
- The person is a member of a team somebody else owns: owner and creator stay (Task 1).
- Balances of the others before and after are equal (Task 1).
- `sil` typed on a Turkish or an English keyboard is accepted (Task 2).
- A second tap while the request runs sends nothing (Tasks 3 and 4).

### Task 1: Database function

**Files:** `supabase-schema.sql`, `shared/types.ts`, `package.json`; test `src/lib/account-delete.sql.test.ts`

**Produces:** `account_delete(p_user uuid, p_label text) returns boolean` (false: no such user); `EventExpense.created_by` and `EventSettlement.created_by` are `string | null`.

- [ ] Test, on PGlite loaded with the whole schema file: each row of the spec table, equal balances, other people's rows untouched, unknown user returns false, schema can be applied twice
- [ ] Run it: fails, function missing
- [ ] Write the function before the final policy block; lock user, teams, events in that order; revoke it from `public, anon, authenticated`
- [ ] Run it: passes. Commit

### Task 2: Route and shared text

**Files:** `src/app/api/users/me/route.ts`, `shared/i18n.ts`, `shared/delete-account.ts`, `src/lib/delete-account.ts`; tests beside them

**Produces:** `DELETE /api/users/me` gives 204, 401 or 500; `confirmsDelete(typed: string, word: string): boolean`; i18n keys `deleteAccount`, `deleteAccountWarning`, `deleteAccountShared`, `deleteAccountConfirm`, `deleteAccountWord`, `deleteAccountBusy`, `deleteAccountFailed`, `deletedUser`

- [ ] Tests: 401 without touching the database; rpc gets the session's id and the label of `lang` (English for anything else, also for no body); 204 for true and false; 500 hides the database message
- [ ] Implement, run, commit

### Task 3: Web

**Files:** `src/components/DeleteAccountMenuItem.tsx` (new, with test), `src/components/SiteHeader.tsx`, `src/app/privacy/page.tsx` and its test

- [ ] Tests: button disabled until the word is typed; sends `DELETE` with `lang`, then `signOutWithPushCleanup`; failure shows the error and does not sign out; one request for two clicks; menu has the privacy link
- [ ] Implement with `Modal`, update the policy in both languages, run, commit

### Task 4: Mobile

**Files:** `mobile/src/components/delete-account.tsx` (new), `mobile/src/app/(app)/settings.tsx`, `mobile/src/lib/auth-context.tsx`; tests in `mobile/src/lib/`

- [ ] Tests: the same as web, with `api.del("/api/users/me", { lang })` and `signOut`; a 404 profile signs out, another error does not
- [ ] Implement with `BottomSheet`, run, commit

### Task 5: Check

- [ ] Both suites, `tsc`, lint, web build, mobile bundle export
- [ ] Ask before push; after approval `/push-gate:push`
