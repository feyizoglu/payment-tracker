import { hashColor } from "./economy";
import type { Occurrence, Team, User } from "./types";

export interface Person {
  name: string;
  color: string;
}

export type People = Record<string, Person>;

// Mirrors the web dashboard's userMap: the signed-in user plus every team member,
// tinted with the colour picked in Settings, else a stable hash of the id.
export function buildPeople(teams: Team[], me: Pick<User, "id" | "email" | "name"> | null): People {
  const people: People = {};
  if (me) people[me.id] = { name: me.name ?? me.email, color: hashColor(me.id) };
  for (const team of teams) {
    for (const member of team.members ?? []) {
      if (!member.user) continue;
      people[member.user_id] = {
        name: member.user.name ?? member.user.email,
        color: member.user.color ?? people[member.user_id]?.color ?? hashColor(member.user_id),
      };
    }
  }
  return people;
}

export function personColor(people: People, userId: string): string {
  return people[userId]?.color ?? hashColor(userId);
}

// Whose payments these are, each once: the user first, then a fixed order, so a person
// keeps the same side of a shared day all month. Nobody when one of them is not
// known, as the colours of the others would claim the whole day.
export function payersOf(occurrences: Pick<Occurrence, "user_id">[], people: People, meId?: string): string[] {
  const ids = [...new Set(occurrences.map((o) => o.user_id))].sort();
  if (ids.some((id) => !people[id])) return [];
  return meId && ids.includes(meId) ? [meId, ...ids.filter((id) => id !== meId)] : ids;
}

// The people the calendar's key names. Someone who only sees their own payments needs no key.
export function calendarKey(occurrences: Pick<Occurrence, "user_id">[], people: People, meId?: string): string[] {
  const ids = payersOf(occurrences.filter((o) => people[o.user_id]), people, meId);
  return ids.some((id) => id !== meId) ? ids : [];
}
