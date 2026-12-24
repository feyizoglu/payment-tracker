# Quick Asset Update Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** One screen updates all own asset amounts, with dates and a twice-a-month reminder.

**Spec:** `docs/superpowers/specs/2026-12-24-asset-quick-update-design.md`

## Tasks (test first in each)

- [x] **1. Database:** `checked_at`, `assets_check(p_user uuid, p_items jsonb) returns void`; `src/lib/assets-check.sql.test.ts` runs the schema in PGlite.
- [x] **2. Shared logic:** `shared/asset-check.ts`: `ownAssets(assets, userId)`, `checkItems(assets, edits) => { items, invalid }`, `checkedText(checkedAt, now, t)`, `ASSETS_CHANGED_ERROR`; texts in `shared/i18n.ts`.
- [x] **3. API:** `PATCH /api/assets`; the single `PATCH` sets `checked_at`.
- [x] **4. Web:** `/economy/update`, button and dates on `/economy`, one PIN for all `/economy` pages.
- [x] **5. Reminder:** `src/lib/nudge.ts` (sending shared with the words nudge), `src/lib/assets-reminder.ts`, cron route, `vercel.json`.
- [x] **6. Mobile:** `asset-check.tsx`, button and dates, notification tap goes through the Economy tab so its PIN applies.

## Review Focus

- An untouched amount with three decimals must not be re-read as thousands.
- A double tap on Save must send once.
- A reminder tapped with the PIN on must open the screen only after the PIN, and once.
