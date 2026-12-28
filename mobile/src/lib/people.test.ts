import { describe, it, expect } from "vitest";
import { hashColor } from "@ptracker/shared/economy";
import type { Team, TeamMember } from "@ptracker/shared/types";
import { buildPeople, calendarKey, payersOf, personColor } from "./people";

function member(user_id: string, name: string | null, color?: string | null): TeamMember {
  return {
    team_id: "t1", user_id, role: "member", joined_at: "",
    user: { id: user_id, email: `${user_id}@x.com`, name, avatar_url: null, color, created_at: "" },
  };
}

function team(...members: TeamMember[]): Team {
  return { id: "t1", name: "home", created_by: "u1", created_at: "", members };
}

describe("buildPeople", () => {
  it("includes the signed-in user with a hash colour when they have no team", () => {
    const people = buildPeople([], { id: "me", email: "me@x.com", name: null });
    expect(people.me).toEqual({ name: "me@x.com", color: hashColor("me") });
  });

  it("uses the colour each member picked", () => {
    const people = buildPeople([team(member("me", "Me", "#10B981"), member("u2", "Cansu", "#3B82F6"))], {
      id: "me", email: "me@x.com", name: "Me",
    });
    expect(people.me.color).toBe("#10B981");
    expect(people.u2).toEqual({ name: "Cansu", color: "#3B82F6" });
  });

  it("falls back to the hash colour for a member without one", () => {
    const people = buildPeople([team(member("u2", null, null))], null);
    expect(people.u2).toEqual({ name: "u2@x.com", color: hashColor("u2") });
  });

  it("skips a member whose user was not loaded", () => {
    const orphan: TeamMember = { ...member("u2", "Cansu"), user: undefined };
    const people = buildPeople([team(orphan, member("u3", "Ali"))], null);
    expect(people).not.toHaveProperty("u2");
    expect(people.u3).toEqual({ name: "Ali", color: hashColor("u3") });
  });
});

describe("personColor", () => {
  it("hashes an unknown user id", () => {
    expect(personColor({}, "ghost")).toBe(hashColor("ghost"));
  });
});

describe("payersOf", () => {
  const person = { name: "A", color: "#3B82F6" };

  it("puts the user first even when a teammate's id sorts before theirs", () => {
    expect(payersOf([{ user_id: "a1" }, { user_id: "z9" }], { a1: person, z9: person }, "z9")).toEqual(["z9", "a1"]);
  });

  it("returns a person with several payments once", () => {
    expect(payersOf([{ user_id: "u2" }, { user_id: "me" }, { user_id: "u2" }], { me: person, u2: person }, "me")).toEqual(["me", "u2"]);
  });

  it("claims a day for nobody when one of its payers is not known", () => {
    expect(payersOf([{ user_id: "me" }, { user_id: "ghost" }], { me: person }, "me")).toEqual([]);
  });

  it("keeps two teammates in one order whichever payment comes first", () => {
    const people = { a1: person, b2: person };
    expect(payersOf([{ user_id: "b2" }, { user_id: "a1" }], people, "me")).toEqual(["a1", "b2"]);
    expect(payersOf([{ user_id: "a1" }, { user_id: "b2" }], people, "me")).toEqual(["a1", "b2"]);
  });
});

describe("calendarKey", () => {
  const person = { name: "A", color: "#3B82F6" };

  it("still names the known people of a month that also has an unknown one", () => {
    const month = [{ user_id: "ghost" }, { user_id: "u2" }, { user_id: "me" }];
    expect(calendarKey(month, { me: person, u2: person }, "me")).toEqual(["me", "u2"]);
  });
});
