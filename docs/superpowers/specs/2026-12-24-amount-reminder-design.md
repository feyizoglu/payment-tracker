# Card statement reminder

## Problem

A card's payment date moves a little every month and its amount is unknown until the statement arrives.
The app shows the usual day with no amount, as if both were settled.

## Decision (owner, 2026-12-24)

Five days before the shown date, at 20:30 Turkish time, the payment's owner gets a notification to
fill in the real date and amount.

## Rules

- Only monthly payments, only when that month has no amount and is not paid. Filling in the amount stops it.
- One message per person, naming the payments and the shown date. No email.
- A tap opens the edit form on the phone when there is one payment, otherwise the month. The web opens the month.
- Any monthly payment without an amount counts, not only cards, so the text names no statement.
- A run that fails is not repeated the next day; the reminder on the evening before still comes.
- The existing reminder on the evening before stays.

## Design

- Cron `/api/cron/send-amount-reminders`, `30 17 * * *` (UTC); logic in `src/lib/amount-reminder.ts`.
- The push data carries `month` too, so an app without this update opens the month. No database change.
