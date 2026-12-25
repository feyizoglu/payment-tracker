import { supabaseAdmin } from "@/lib/supabase";
import { normalizeEmail } from "@/lib/email";
import { open, seal } from "@/lib/sealed";
import { balances } from "@/lib/split";
import type {
  EventDetail,
  EventExpense,
  EventExpenseShare,
  EventParticipant,
  EventSettlement,
  EventStatus,
  ExpenseInput,
  SplitEvent,
} from "@/types";

type Db = ReturnType<typeof supabaseAdmin>;

function fail(context: string, error: { message: string }): never {
  console.error(`events-repo ${context}:`, error);
  throw new Error(error.message);
}

const PARTICIPANT_COLUMNS = "id, event_id, user_id, display_name, display_name_enc, created_at, user:users(id, name, email, color)";
// An expense with its shares, the same for the event page and the event list, so both compute the same balance.
const EXPENSE_COLUMNS = "*, shares:event_expense_shares(participant_id, amount_minor, amount_minor_enc)";

// The caller's own participant row in an event, or null when they are not in it.
export async function findMyParticipant(db: Db, eventId: string, userId: string): Promise<{ id: string } | null> {
  const { data, error } = await db
    .from("event_participants")
    .select("id")
    .eq("event_id", eventId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) fail("findMyParticipant", error);
  return data;
}

export async function getEvent(db: Db, eventId: string): Promise<SplitEvent | null> {
  const { data, error } = await db.from("events").select("*").eq("id", eventId).maybeSingle();
  if (error) fail("getEvent", error);
  return open(data);
}

export async function listParticipants(db: Db, eventId: string): Promise<EventParticipant[]> {
  const { data, error } = await db
    .from("event_participants")
    .select(PARTICIPANT_COLUMNS)
    .eq("event_id", eventId)
    .order("created_at")
    .order("id");
  if (error) fail("listParticipants", error);
  return open(data ?? []) as unknown as EventParticipant[];
}

export async function loadEventDetail(db: Db, eventId: string, preloaded?: SplitEvent): Promise<EventDetail | null> {
  const event = preloaded ?? (await getEvent(db, eventId));
  if (!event) return null;
  const [participants, expenses, settlements] = await Promise.all([
    listParticipants(db, eventId),
    db
      .from("event_expenses")
      .select(EXPENSE_COLUMNS)
      .eq("event_id", eventId)
      .order("spent_on", { ascending: false })
      .order("created_at", { ascending: false }),
    db.from("event_settlements").select("*").eq("event_id", eventId).order("created_at"),
  ]);
  if (expenses.error) fail("loadEventDetail expenses", expenses.error);
  if (settlements.error) fail("loadEventDetail settlements", settlements.error);
  return { ...event, participants, expenses: open(expenses.data ?? []), settlements: open(settlements.data ?? []) };
}

export interface MyEventRows {
  event: SplitEvent;
  myParticipantId: string;
  expenses: EventExpense[];
  settlements: EventSettlement[];
}

// Every event the user takes part in, with what GET /api/events needs to compute their
// balance, in four queries however many events there are. Unordered; the route sorts.
export async function loadMyEvents(db: Db, userId: string): Promise<MyEventRows[]> {
  const mine = await db.from("event_participants").select("id, event_id").eq("user_id", userId);
  if (mine.error) fail("loadMyEvents participants", mine.error);
  const myIdByEvent = new Map((mine.data ?? []).map((r: { id: string; event_id: string }) => [r.event_id, r.id]));
  const ids = [...myIdByEvent.keys()];
  if (ids.length === 0) return [];
  const [events, expenses, settlements] = await Promise.all([
    db.from("events").select("*").in("id", ids),
    db.from("event_expenses").select(EXPENSE_COLUMNS).in("event_id", ids),
    db.from("event_settlements").select("*").in("event_id", ids),
  ]);
  if (events.error) fail("loadMyEvents events", events.error);
  if (expenses.error) fail("loadMyEvents expenses", expenses.error);
  if (settlements.error) fail("loadMyEvents settlements", settlements.error);
  const byEvent = <T extends { event_id: string }>(rows: T[] | null) => {
    const out = new Map<string, T[]>();
    for (const r of rows ?? []) {
      const list = out.get(r.event_id);
      if (list) list.push(r);
      else out.set(r.event_id, [r]);
    }
    return out;
  };
  const expensesByEvent = byEvent<EventExpense>(open(expenses.data));
  const settlementsByEvent = byEvent<EventSettlement>(open(settlements.data));
  return (open(events.data ?? []) as SplitEvent[]).map((event) => ({
    event,
    myParticipantId: myIdByEvent.get(event.id)!,
    expenses: expensesByEvent.get(event.id) ?? [],
    settlements: settlementsByEvent.get(event.id) ?? [],
  }));
}

export async function createEvent(db: Db, userId: string, name: string, eventDate: string | null): Promise<SplitEvent> {
  const { data, error } = await db
    .from("events")
    .insert(seal("events", { name, event_date: eventDate, created_by: userId }))
    .select()
    .single();
  if (error) fail("createEvent", error);
  const { error: pErr } = await db.from("event_participants").insert({ event_id: data.id, user_id: userId });
  if (pErr) {
    const { error: dErr } = await db.from("events").delete().eq("id", data.id);
    if (dErr) console.error("events-repo createEvent rollback:", dErr);
    fail("createEvent participant", pErr);
  }
  return open(data);
}

export async function updateEvent(
  db: Db,
  eventId: string,
  patch: Partial<{ name: string; event_date: string | null; status: EventStatus }>
): Promise<void> {
  const { error } = await db.from("events").update(seal("events", patch)).eq("id", eventId);
  if (error) fail("updateEvent", error);
}

export async function deleteEvent(db: Db, eventId: string): Promise<void> {
  const { error } = await db.from("events").delete().eq("id", eventId);
  if (error) fail("deleteEvent", error);
}

export async function findUserByEmail(db: Db, email: string): Promise<{ id: string } | null> {
  const { data, error } = await db.from("users").select("id").eq("email", normalizeEmail(email)).maybeSingle();
  if (error) fail("findUserByEmail", error);
  return data;
}

// True when the two users are members of at least one common team.
export async function shareATeam(db: Db, a: string, b: string): Promise<boolean> {
  const { data, error } = await db.from("team_members").select("team_id, user_id").in("user_id", [a, b]);
  if (error) fail("shareATeam", error);
  const teamsOf = (u: string) => new Set((data ?? []).filter((r) => r.user_id === u).map((r) => r.team_id));
  const mine = teamsOf(a);
  return [...teamsOf(b)].some((t) => mine.has(t));
}

// Returns null when the user is already in the event (unique index).
export async function addParticipant(
  db: Db,
  eventId: string,
  who: { user_id: string } | { display_name: string }
): Promise<EventParticipant | null> {
  const { data, error } = await db
    .from("event_participants")
    .insert(seal("event_participants", { event_id: eventId, ...who }))
    .select(PARTICIPANT_COLUMNS)
    .single();
  if (error?.code === "23505") return null;
  if (error) fail("addParticipant", error);
  return open(data) as unknown as EventParticipant;
}

export async function participantIsReferenced(db: Db, participantId: string): Promise<boolean> {
  const checks = await Promise.all([
    db.from("event_expenses").select("id", { count: "exact", head: true }).eq("paid_by", participantId),
    db.from("event_expense_shares").select("expense_id", { count: "exact", head: true }).eq("participant_id", participantId),
    db.from("event_settlements").select("id", { count: "exact", head: true }).eq("from_participant", participantId),
    db.from("event_settlements").select("id", { count: "exact", head: true }).eq("to_participant", participantId),
  ]);
  for (const c of checks) if (c.error) fail("participantIsReferenced", c.error);
  return checks.some((c) => (c.count ?? 0) > 0);
}

// "referenced": an expense, share or settlement still points to the participant.
// "creator": the event belongs to them, maybe only since the caller looked.
export async function deleteParticipant(
  db: Db,
  participantId: string
): Promise<"deleted" | "referenced" | "creator"> {
  const { data, error } = await db.rpc("event_participant_delete", { p_id: participantId });
  if (error?.code === "23503") return "referenced";
  if (error) fail("deleteParticipant", error);
  return data === false ? "creator" : "deleted";
}

// The secret arguments of the two expense functions.
function sealedExpense(input: Omit<ExpenseInput, "split">, shares: EventExpenseShare[]) {
  const { description_enc, amount_minor_enc } = seal("event_expenses", {
    description: input.description,
    amount_minor: input.amount_minor,
  });
  return {
    p_description_enc: description_enc,
    p_amount_minor_enc: amount_minor_enc,
    p_shares: shares.map(({ participant_id, amount_minor }) => ({
      participant_id,
      amount_minor_enc: seal("event_expense_shares", { amount_minor }).amount_minor_enc,
    })),
  };
}

export async function insertExpense(
  db: Db,
  eventId: string,
  userId: string,
  input: Omit<ExpenseInput, "split">,
  shares: EventExpenseShare[]
): Promise<{ id: string }> {
  const { data, error } = await db.rpc("event_expense_insert_sealed", {
    p_event_id: eventId,
    p_created_by: userId,
    ...sealedExpense(input, shares),
    p_currency: input.currency,
    p_paid_by: input.paid_by,
    p_spent_on: input.spent_on,
  });
  if (error) fail("insertExpense", error);
  return { id: data as string };
}

export async function replaceExpense(
  db: Db,
  expenseId: string,
  input: Omit<ExpenseInput, "split">,
  shares: EventExpenseShare[]
): Promise<void> {
  const { error } = await db.rpc("event_expense_replace_sealed", {
    p_expense_id: expenseId,
    ...sealedExpense(input, shares),
    p_currency: input.currency,
    p_paid_by: input.paid_by,
    p_spent_on: input.spent_on,
  });
  if (error) fail("replaceExpense", error);
}

export async function expenseEventId(db: Db, expenseId: string): Promise<string | null> {
  const { data, error } = await db.from("event_expenses").select("event_id").eq("id", expenseId).maybeSingle();
  if (error) fail("expenseEventId", error);
  return data?.event_id ?? null;
}

export async function deleteExpense(db: Db, expenseId: string): Promise<void> {
  const { error } = await db.from("event_expenses").delete().eq("id", expenseId);
  if (error) fail("deleteExpense", error);
}

export class SettlementExceedsDebt extends Error {
  constructor() {
    super("Settlement exceeds the current debt");
    this.name = "SettlementExceedsDebt";
  }
}

const SETTLEMENT_TRIES = 5;

// Refuses an amount above what `from` owes and `to` is owed in that currency. The database cannot read the
// amounts, so the debt is computed here, and the insert is refused (P0410) when the event changed since: two
// clients cannot both pay one debt. The version is read first, or a change between the reads would go unseen.
export async function insertSettlement(
  db: Db,
  eventId: string,
  userId: string,
  s: Pick<EventSettlement, "from_participant" | "to_participant" | "amount_minor" | "currency">
): Promise<EventSettlement> {
  for (let attempt = 1; ; attempt++) {
    const event = await db.from("events").select("ledger_version").eq("id", eventId).single();
    if (event.error) fail("insertSettlement event", event.error);
    const [expenses, settlements] = await Promise.all([
      db.from("event_expenses").select(EXPENSE_COLUMNS).eq("event_id", eventId),
      db.from("event_settlements").select("*").eq("event_id", eventId),
    ]);
    if (expenses.error) fail("insertSettlement expenses", expenses.error);
    if (settlements.error) fail("insertSettlement settlements", settlements.error);
    const net = balances(open(expenses.data ?? []), open(settlements.data ?? []))[s.currency] ?? {};
    const debt = Math.min(-(net[s.from_participant] ?? 0), net[s.to_participant] ?? 0);
    if (s.amount_minor > debt) throw new SettlementExceedsDebt();

    const { data, error } = await db.rpc("event_settlement_insert_sealed", {
      p_event_id: eventId,
      p_created_by: userId,
      p_from: s.from_participant,
      p_to: s.to_participant,
      p_amount_minor_enc: seal("event_settlements", { amount_minor: s.amount_minor }).amount_minor_enc,
      p_currency: s.currency,
      p_ledger_version: event.data.ledger_version,
    });
    if (!error) return open(data);
    if (error.code !== "P0410" || attempt === SETTLEMENT_TRIES) fail("insertSettlement", error);
  }
}

export async function settlementEventId(db: Db, settlementId: string): Promise<string | null> {
  const { data, error } = await db.from("event_settlements").select("event_id").eq("id", settlementId).maybeSingle();
  if (error) fail("settlementEventId", error);
  return data?.event_id ?? null;
}

export async function deleteSettlement(db: Db, settlementId: string): Promise<void> {
  const { error } = await db.from("event_settlements").delete().eq("id", settlementId);
  if (error) fail("deleteSettlement", error);
}
