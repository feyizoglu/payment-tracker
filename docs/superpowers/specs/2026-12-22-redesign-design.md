# Redesign (web and mobile)

The owner supplied 22 HTML screens ("PayTrack iyileştirme") and asked for the project to follow them. They cover the payments, reports, economy and games screens. The HTML files are the reference and stay outside the repository.

## Goals

- Both apps look and behave like the supplied screens.
- Screens without a design take the same colours, type, cards and controls; what they do does not change.
- Dark mode, English, the PIN locks and game mode keep working.
- The mobile part ships with `eas update`. No new native module, so no new APK.

## What changes in behaviour

- **Payments:** a "left this month" headline with a paid bar; groups by urgency (overdue, this week, by month end, paid) instead of by day; one detail sheet for paying, editing and deleting; undo for six seconds after a payment is ticked; team filter on mobile.
- **Add payment:** the plan in words under the form, updated while typing; the disabled button says what is missing.
- **Reports:** three one-tap ranges and one summary. "What I'll pay until" is gone, because the "left" sum of a range answers it.
- **Economy:** display currency first, one card per bank, a whole row opens the asset.
- **Web payments:** the month's list and the calendar sit side by side; one dialog pays, edits and deletes; a tick can be undone. The site remembers the chosen language.
- **Games:** a tiled list split into "together" and "alone"; Imposter is set up on one screen, with the rules in one line that opens. A deal turn says "Look at your card first" until the card was seen. Secret Word always uses the dark game look. The three drawn games fill the screen, with the score and the best in a strip on top.

## Approaches

1. **Screen by screen, four pull requests (chosen):** mobile payments/reports/economy, web, game lists, games. Each part can be tried on the phone. Old and new screens live side by side for a while. After the first part the owner asked for the rest together, so web, game lists and games are one pull request.
2. One pull request: the look changes at once, but it is hard to review and one bug holds everything back.

## Differences from the supplied screens

- "This week" means today and the next five days, whatever day it is. The owner chose this over the calendar week on 2026-12-23.
- The web "All" view stays, as an "All series" button beside Reports. The three stat cards go.
- Dark colours are ours; the design has only light ones. Colours still come from the CSS variables in `mobile/tailwind.css` and `src/app/globals.css`.
- The mobile asset row opens the existing asset screen instead of an inline amount field, because that screen also changes the bank and deletes.
- Each bank card keeps an "Add asset" row for adding to the same bank.
- The detail sheet adds the "this and following" question on a day change and a link to the full form, which handles several currencies and reset.
- The other games keep their setup steps; only Imposter has a one-screen design.
- In game mode the exit is on the games list only. The other game screens lead back to that list.
- Scale shows the team's name where the design shows the clue: the clue is said aloud and the app never knows it.
- Mobile icons are SF Symbols and Material Symbols, not the drawn SVGs, which would need a native module.

## Shared logic

`shared/month-view.ts` (groups, summary, due labels, team filter), `shared/money.ts` (reading and writing amounts) and `planUndoPaid` in `shared/mark-paid.ts` are used by both apps.
