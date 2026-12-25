# A fixed amount for a monthly payment

## Problem

Building dues have no end and cost the same every month until the yearly raise. A monthly payment has no
amount of its own, so it has to be typed every month. The workaround was a plan of 100 instalments, whose
total means nothing.

## Decision (owner, 2026-12-25)

A monthly payment can have a monthly amount. It is used for every month until it is changed.

## Rules

- The amount is optional. Without one nothing changes: each month is typed in, and the reminder for a blank
  amount is sent. This is what a card bill needs.
- It is set in the add form and in "Edit the whole series". There a change counts from the month the form was
  opened from, or the current one, and the form names that month. A month that is already paid keeps
  the amount it was paid at, or stays blank when it had none.
  That kept amount ends when the month is marked unpaid, and undoing that brings it back. A typed amount stays.
  Earlier months keep their amount and currency. An amount the first month had of its own is dropped.
- When one month of such a series gets another amount, the app asks: only this one, or this and following months.
  The question is not asked for a series without a monthly amount, or a card bill would become a fixed one.
- "This and following months" replaces changes planned for later months. A later month with an amount of its own keeps it.
- Several currencies in one month stay an amount of that month only.

## Design

- `recurring_payments.amount_changes`: `[{"from":"yyyy-MM-01","amount":N|null,"currency":"TRY"}]`, like `day_changes`. The latest one on or
  before a month wins; null goes back to typing. A request names the column only when an amount is set, so
  everything else works before the column exists.
- `recurringOccurrenceForMonth` falls back to it, so the calendar, reports, widget and reminders follow.
- `PUT /api/recurring/[id]/day-forward` also takes `amount` and `amount_currency`; `PATCH /api/recurring/[id]` takes `amount`, `amount_currency` and `amount_from`.
- A change of `amount_changes` is refused with 409 when someone else changed the list meanwhile.
- When the series moves to another currency, an older single `amount` of a month becomes a line in the old one.

## Approaches

- Instalment plans without an end: rejected, the total and what is left would mean nothing.
- An automatic yearly raise: rejected, the rate differs every year.
- A button that converts a plan: rejected, one plan needs it once and it can be done by hand.
