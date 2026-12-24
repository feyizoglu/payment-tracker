import { describe, expect, it } from "vitest";
import { eventShareText } from "./event-share";
import { translationsFor } from "./i18n";
import type { EventDetail } from "@/types";

const t = translationsFor("tr");
const person = (id: string, display_name: string | null, user: { name: string | null; email: string } | null = null) => ({
  id, event_id: "e1", user_id: user ? id : null, display_name, created_at: "", user: user && { id, color: null, ...user },
});
const expense = (id: string, description: string, amount_minor: number, currency = "TRY") => ({
  id, event_id: "e1", description, amount_minor, currency, paid_by: "p1", spent_on: "2026-12-20", created_by: null, created_at: "",
  shares: [{ participant_id: "p1", amount_minor: amount_minor / 2 }, { participant_id: "p2", amount_minor: amount_minor / 2 }],
});
const paid = (amount_minor: number) => ({
  id: `s${amount_minor}`, event_id: "e1", from_participant: "p2", to_participant: "p1", amount_minor, currency: "TRY", created_by: null, created_at: "",
});
const trip = (over: Partial<EventDetail> = {}): EventDetail => ({
  id: "e1", name: "Trip", event_date: null, created_by: "p1", status: "open", created_at: "",
  participants: [person("p1", "Ann"), person("p2", "Ben")],
  expenses: [expense("x1", "Dinner", 100000)],
  settlements: [],
  ...over,
} as EventDetail);

describe("eventShareText", () => {
  it("says who pays whom and what was spent", () => {
    expect(eventShareText(trip(), t, false)).toBe("Trip: kim kime ne verecek\n\nBen → Ann: ₺500,00\n\nToplam harcama: ₺1.000,00");
  });

  it("asks only for what is still owed", () => {
    expect(eventShareText(trip({ settlements: [paid(20000)] }), t, false)).toContain("Ben → Ann: ₺300,00");
  });

  it("says that everyone is even", () => {
    expect(eventShareText(trip({ settlements: [paid(50000)] }), t, false)).toContain("\n\nHerkes ödeşmiş\n\n");
  });

  it("keeps the currencies apart", () => {
    const text = eventShareText(trip({ expenses: [expense("x1", "Dinner", 100000), expense("x2", "Taxi", 2000, "USD")] }), t, false);
    expect(text).toContain("Ben → Ann: ₺500,00\nBen → Ann: $10,00");
    expect(text).toContain("Toplam harcama: ₺1.000,00 + $20,00");
  });

  it("lists the expenses and the payments already made when asked", () => {
    const text = eventShareText(trip({ settlements: [paid(20000)] }), t, true);
    expect(text).toMatch(/\n\nHarcamalar\nDinner: ₺1\.000,00 \(Ödeyen: Ann\)\n\nÖdemeler\nBen → Ann: ₺200,00$/);
    expect(eventShareText(trip(), t, true)).not.toContain("Ödemeler");
  });

  it("never sends an email address", () => {
    const participants = [person("p1", null, { name: null, email: "ann@x.com" }), person("p2", "ben@y.com")];
    const text = eventShareText(trip({ participants } as Partial<EventDetail>), t, true);
    expect(text).toContain("ben → ann:");
    expect(text).not.toContain("@");
    const inside = [person("p1", "Ann (ann@x.com)"), person("p2", "Ben @home")];
    expect(eventShareText(trip({ participants: inside } as Partial<EventDetail>), t, false)).toContain("Ben @home → Ann (ann):");
  });

  it("keeps two people with the same short name apart", () => {
    const participants = [person("p1", null, { name: null, email: "ali@x.com" }), person("p2", null, { name: null, email: "ali@y.com" })];
    expect(eventShareText(trip({ participants } as Partial<EventDetail>), t, false)).toContain("ali (2) → ali:");
  });

  it("still says who pays whom when only a payment is left", () => {
    const text = eventShareText(trip({ expenses: [], settlements: [paid(20000)] }), t, true);
    expect(text).toBe("Trip: kim kime ne verecek\n\nAnn → Ben: ₺200,00\n\nÖdemeler\nBen → Ann: ₺200,00");
  });
});
