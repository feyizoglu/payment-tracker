import type { Translations } from "./i18n";
import { balances, formatMinor, participantLabel, suggestTransfers } from "./split";
import type { EventDetail } from "./types";

type Texts = Pick<
  Translations,
  "numberLocale" | "shareEventTitle" | "allSettled" | "totalSpent" | "expenses" | "paidBy" | "payments"
>;

/** The message that tells a group who still pays whom, with the expenses behind it when asked. */
export function eventShareText(event: EventDetail, t: Texts, withExpenses: boolean): string {
  // The message leaves the app, so an email address used as a name is cut at the @.
  const name = (id: string) => {
    const person = event.participants.find((p) => p.id === id);
    const label = person ? participantLabel(person) : "?";
    return label.split("@")[0] || label;
  };
  const money = (minor: number, currency: string) => formatMinor(minor, currency, t.numberLocale);
  const transfer = (from: string, to: string, minor: number, currency: string) =>
    `${name(from)} → ${name(to)}: ${money(minor, currency)}`;

  const debts = suggestTransfers(balances(event.expenses, event.settlements)).map((tr) =>
    transfer(tr.from, tr.to, tr.amount_minor, tr.currency)
  );
  const totals = new Map<string, number>();
  for (const e of event.expenses) totals.set(e.currency, (totals.get(e.currency) ?? 0) + e.amount_minor);

  const parts = [
    `${event.name}: ${t.shareEventTitle}`,
    debts.join("\n") || t.allSettled,
    `${t.totalSpent}: ${[...totals].map(([currency, minor]) => money(minor, currency)).join(" + ")}`,
  ];
  if (withExpenses) {
    const expenses = event.expenses.map(
      (e) => `${e.description}: ${money(e.amount_minor, e.currency)} (${t.paidBy}: ${name(e.paid_by)})`
    );
    parts.push([t.expenses, ...expenses].join("\n"));
    const payments = event.settlements.map((s) =>
      transfer(s.from_participant, s.to_participant, s.amount_minor, s.currency)
    );
    if (payments.length > 0) parts.push([t.payments, ...payments].join("\n"));
  }
  return parts.join("\n\n");
}
