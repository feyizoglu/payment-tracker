# Open the bank of a payment

## Problem

A card payment is seen in the calendar, and the bank's app is then looked for by hand.

## Decision (owner, 2026-12-25)

A payment or reminder can have a bank. Its window has a button that opens that bank's app.
The banks are the ones the owner's family uses: Enpara, Garanti BBVA, İş Bankası, QNB, TEB, Ziraat.

## Rules

- The bank is optional and belongs to the whole series. It is chosen in the add form and in "Edit the whole series".
- The button is inside the payment's window. A tap on the payment itself does not leave the app, or the amount
  could not be entered and the payment not marked as paid.
- The window stays open behind the bank's app.
- Only the app is opened, no page in it: the banks offer no public link to their card payment page.
- The web opens the bank's site in a new tab.

## Design

- `payments.bank` and `recurring_payments.bank`, null for none. The API takes only ids from `shared/banks.ts`. A request
  names the column only when a bank is set or changed, so everything else works before the column exists.
- Android: `openApplication` of `expo-intent-launcher`, with the packages named in the manifest (`mobile/app.config.js`).
  An app installed before this module opens the Play Store page instead. The runtime version stays the same, as
  the update runs on both.
- iPhone: a link of the bank's site that its `apple-app-site-association` file gives to the app (all but Yapı Kredi),
  else the App Store page, which has an Open button. Without the app such a link opens a web page.

## Approaches

- A tap that jumps straight to the bank: rejected, see above.
- iPhone URL schemes: no official list was found, and a wrong one fails silently.
