# Share an event's result

## Problem

After an event is split, the people in it are told by hand who pays whom.

## Decision (owner, 2026-12-25)

A share button on the event page sends a text through the phone's share menu. An image was set aside for now:
it needs a native module, so a new build on both phones, and amounts in it cannot be copied.

## Rules

- The text holds the event name, the transfers still open and the total spent per currency. When nothing is
  open it says that everyone is even.
- A switch, off by default, adds the expenses with their payer and the payments already made.
- Of an email address in a name only the part before the @ is sent. People who then have the same name get a
  number.
- Hidden while the event has no expenses and no payments; also there on a closed event.
- On the web, a browser without a share menu copies the text instead.

## Design

`shared/event-share.ts` builds the text for web (`ShareEvent.tsx`) and mobile (`share-event.tsx`, React Native `Share`).
