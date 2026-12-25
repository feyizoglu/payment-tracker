# Encrypt financial data: plan

Spec: `docs/superpowers/specs/2026-12-25-encrypt-financial-data-design.md`

- [x] 1. `src/lib/sealed.ts` with tests: round trip, wrong key, tampering, rounding, fallback, guards.
- [x] 2. `supabase-schema.sql`: `_enc` columns, relaxed constraints, `ledger_version`, sealed functions; PGlite tests.
- [x] 3. Payments, recurring and assets routes, `paid-months`, reminders.
- [x] 4. `events-repo`: sealed writes, settlement with ledger version and retry.
- [x] 5. `scripts/encrypt-data.ts`: seal, check, clear.
- [x] 6. Privacy page, README.
- [x] 7. Lint, types, all tests; end-to-end run against a local Postgres and PostgREST.
- [ ] 8. Owner: backup, SQL, key, merge, script (see Rollout in the spec).
