import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";

vi.mock("react/jsx-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("react/jsx-dev-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("lucide-react", async (load) => (await import("@/test-utils/host")).noIcons(await load()));
vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: { user: { id: "u-1", name: "Test", email: "t@example.com" } }, status: "authenticated" }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams("month=2026-11"),
}));
vi.mock("next/link", () => ({ default: () => null }));
vi.mock("@/components/PushToggle", () => ({ default: () => null }));

import DashboardPage from "./page";
import { LanguageProvider } from "@/lib/i18n";
import { button, click, field, mount, nodes, Refused, run, sent, shows, stubFetch, submit, textOf, texts, type, unmount } from "@/test-utils/host";
import type { Payment, RecurringPayment, Team } from "@/types";

const loan: Payment = {
  id: "p-1", team_id: null, user_id: "u-1", name: "Loan", amount: 1200, currency: "TRY",
  start_date: "2026-09-10", day_of_month: 10, total_installments: 12, paid_installments: 0, created_at: "",
};
const power: RecurringPayment = {
  id: "r-1", team_id: "home", user_id: "u-2", name: "Power", currency: "TRY", day_of_month: 24,
  start_month: "2026-11-01", end_month: null, created_at: "", entries: [],
};
const home: Team = { id: "home", name: "Home", created_by: "u-1", created_at: "", members: [{ team_id: "home", user_id: "u-1", role: "owner", joined_at: "" }] };
const lists: Record<string, unknown> = { "/api/payments?filter=all": [loan], "/api/recurring?filter=all": [power], "/api/teams": [home] };

const serve = (change: () => unknown = () => null) =>
  stubFetch((url, init) => (init?.method ? change() : lists[url]));
const render = () => mount(createElement(LanguageProvider, { initialLang: "en" }, createElement(DashboardPage)));
const tick = () => nodes("button").find((n) => n.props.role === "checkbox" && String(n.props["aria-label"]).startsWith("Loan"));
const loads = (fetch: ReturnType<typeof serve>) => fetch.mock.calls.filter(([url]) => url === "/api/payments?filter=all").length;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 5, 9));
});
afterEach(async () => {
  await unmount();
  vi.useRealTimers();
});

describe("Dashboard", () => {
  it("shows the month from the link with what is left of it", async () => {
    serve();
    await render();
    expect(shows("November 2026")).toBe(true);
    expect(shows("₺100.00")).toBe(true);
    expect(shows("1 payment has no amount yet and is not in the total")).toBe(true);
  });

  it("ticks a payment at once, then takes it back to the count from before", async () => {
    const fetch = serve();
    await render();
    await click("Loan: mark as paid");
    // Ticking November (the third installment) also ticks the two before it.
    expect(sent(fetch)).toEqual({ url: "/api/payments/p-1", method: "PATCH", body: { paid_installments: 3 } });
    expect(shows("Paid (1)")).toBe(true);
    await click("Undo");
    expect(sent(fetch)?.body).toEqual({ paid_installments: 0 });
    expect(shows("Paid (1)")).toBe(false);
    expect(loads(fetch)).toBe(1);
  });

  it("drops the tick, reloads and says so when the change is refused", async () => {
    const fetch = serve(() => new Refused());
    await render();
    await click("Loan: mark as paid");
    expect(shows("Paid (1)")).toBe(false);
    expect(shows("Could not update")).toBe(true);
    expect(nodes("button").some((n) => textOf(n.props.children) === "Undo")).toBe(false);
    expect(loads(fetch)).toBe(2);
  });

  it("takes a refused tick back in the payment's open dialog too", async () => {
    let answer: (v: unknown) => void = () => undefined;
    const fetch = serve(() => new Promise((r) => (answer = r)));
    await render();
    await run(() => {
      (tick()!.props.onClick as () => void)();
    });
    await click("Paid (1)");
    await click("Loan10 Nov Tue");
    expect(shows("Mark as unpaid")).toBe(true);
    await run(() => answer(new Refused()));
    expect(shows("Mark as unpaid")).toBe(false);
    await click("Mark as paid");
    expect(sent(fetch)?.body).toEqual({ paid_installments: 3 });
    await run(() => answer(null));
  });

  it("takes the failure message away when the next tick goes through", async () => {
    let refuse = true;
    serve(() => (refuse ? new Refused() : null));
    await render();
    await click("Loan: mark as paid");
    expect(shows("Could not update")).toBe(true);
    refuse = false;
    await click("Loan: mark as paid");
    expect(shows("Paid (1)")).toBe(true);
    expect(shows("Could not update")).toBe(false);
  });

  it("takes the failure message away when the lists load again on another try", async () => {
    serve(() => new Refused());
    await render();
    await click("Loan: mark as paid");
    expect(shows("Could not update")).toBe(true);
    await click("Try again");
    expect(shows("Could not update")).toBe(false);
  });

  it("does not let an older load take a stored tick back", async () => {
    let answer: (v: unknown) => void = () => undefined;
    let slow = false;
    let stored = loan;
    const fetch = stubFetch((url, init) => {
      if (init?.method) return (stored = { ...loan, paid_installments: 3 });
      if (url !== "/api/payments?filter=all") return lists[url];
      if (!slow) return [stored];
      slow = false;
      return new Promise((r) => (answer = r));
    });
    await render();
    slow = true;
    await click("Power24 Nov Tue");
    await click("Close");
    await click("All series");
    await click("Loan: Edit the whole series");
    stored = loan;
    await submit();
    await click("Back to the month");
    await click("Loan: mark as paid");
    expect(shows("Paid (1)")).toBe(true);
    await run(() => answer([loan]));
    expect(shows("Paid (1)")).toBe(true);
    expect(loads(fetch)).toBe(3);
  });

  it("keeps the newer load's lists when an older load answers late", async () => {
    let answer: (v: unknown) => void = () => undefined;
    let next: "refuse" | "hold" | "new" = "refuse";
    const fetch = stubFetch((url) => {
      if (url !== "/api/payments?filter=all") return lists[url];
      if (next === "refuse") return new Refused();
      if (next === "new") return [{ ...loan, paid_installments: 3 }];
      return new Promise((r) => (answer = r));
    });
    await render();
    next = "hold";
    await click("Try again");
    next = "new";
    await click("Try again");
    expect(shows("Paid (1)")).toBe(true);
    await run(() => answer([loan]));
    expect(shows("Paid (1)")).toBe(true);
    expect(loads(fetch)).toBe(3);
  });

  it("sends one change while the first is still running", async () => {
    let finish: (v: unknown) => void = () => undefined;
    const fetch = serve(() => new Promise((r) => (finish = r)));
    await render();
    const press = tick()!.props.onClick as () => void;
    await run(() => {
      press();
      press();
    });
    expect(fetch.mock.calls.filter(([, init]) => init?.method)).toHaveLength(1);
    await run(() => finish(null));
  });

  it("holds another month of the same plan while its first change is running", async () => {
    let finish: (v: unknown) => void = () => undefined;
    const fetch = serve(() => new Promise((r) => (finish = r)));
    const patches = () => fetch.mock.calls.filter(([, init]) => init?.method === "PATCH").map(([url]) => url);
    await render();
    await run(() => {
      (tick()!.props.onClick as () => void)();
    });
    await click("Next month");
    expect(shows("December 2026")).toBe(true);
    await run(() => {
      (tick()!.props.onClick as () => void)();
    });
    expect(patches()).toEqual(["/api/payments/p-1"]);
    await run(() => finish(null));
    await run(() => {
      (tick()!.props.onClick as () => void)();
    });
    expect(patches()).toEqual(["/api/payments/p-1", "/api/payments/p-1"]);
    await run(() => finish(null));
  });

  it("keeps the undo on the last change, whichever list it was made in", async () => {
    const fetch = serve();
    await render();
    await click("Loan: mark as paid");
    expect(nodes("button").some((n) => textOf(n.props.children) === "Undo")).toBe(true);
    await click("All series");
    await click("Loan: Number of Installments");
    await click("10 Dec 2026: mark as paid");
    expect(sent(fetch)?.body).toEqual({ paid_installments: 4 });
    await click("Undo");
    expect(sent(fetch)?.body).toEqual({ paid_installments: 3 });
    await click("10 Dec 2026: mark as paid");
    await click("Loan: Edit the whole series");
    await submit();
    expect(nodes("button").some((n) => textOf(n.props.children) === "Undo")).toBe(false);
  });

  it("shows a teammate's payment without the actions only they can use, also to the owner of the team", async () => {
    serve();
    await render();
    await click("Power");
    expect(nodes("form")).toHaveLength(0);
    expect(nodes("button").some((n) => textOf(n.props.children) === "Delete series")).toBe(false);
  });

  it("filters the month by team", async () => {
    serve();
    await render();
    await click("Home");
    expect(tick()).toBeUndefined();
    expect(button("Home").props["aria-pressed"]).toBe(true);
  });

  it("shows every team again when the filtered team is gone", async () => {
    let teams = [home];
    stubFetch((url, init) => {
      if (init?.method) return (teams = []);
      return url === "/api/teams" ? teams : lists[url];
    });
    await render();
    await click("Home");
    expect(tick()).toBeUndefined();
    await click("Teams");
    await type({ placeholder: "New team name…" }, "Work");
    await submit();
    expect(tick()).toBeDefined();
    expect(button("All").props["aria-pressed"]).toBe(true);
  });

  it("keeps the payments when only the teams do not load", async () => {
    stubFetch((url) => (url === "/api/teams" ? new Refused() : lists[url]));
    await render();
    expect(tick()).toBeDefined();
    expect(shows("₺100.00")).toBe(true);
    expect(shows("Could not load")).toBe(false);
  });

  it("adds on the day the calendar shows, the first of another month included", async () => {
    serve();
    await render();
    await click("18 November");
    await click("Add Payment");
    expect(field({ type: "date" }, 1).props.value).toBe("2026-11-18");
    await click("Close");
    Object.assign(window, { matchMedia: () => ({ matches: true }) });
    await click("Next month");
    await click("Add Payment");
    expect(field({ type: "date" }, 1).props.value).toBe("2026-12-01");
  });

  it("goes to the month of a tapped neighbouring day and keeps the day chosen", async () => {
    serve();
    await render();
    await click("Next month");
    await click("1 January");
    expect(shows("January 2027")).toBe(true);
    expect(button("1 January").props["aria-pressed"]).toBe(true);
  });

  it("adds on today when no calendar is on the screen and no day was tapped", async () => {
    serve();
    await render();
    const wide = (matches: boolean) => Object.assign(window, { matchMedia: () => ({ matches }) });
    wide(false);
    await click("Next month");
    await click("Add Payment");
    expect(field({ type: "date" }, 1).props.value).toBe("2026-11-05");
    await click("Close");
    wide(true);
    await click("Add Payment");
    expect(field({ type: "date" }, 1).props.value).toBe("2026-12-01");
    await click("Close");
    await click("All series");
    await click("Add Payment");
    expect(field({ type: "date" }).props.value).toBe("2026-11-05");
  });

  it("goes from one payment to its full form and to its series", async () => {
    serve();
    await render();
    await click("Loan10 Nov Tue");
    await click("Edit this installment");
    await click("Add another currency or reset");
    expect(shows("Edit Installment")).toBe(true);
    await click("Close");
    await click("Loan10 Nov Tue");
    await click("Edit the whole series");
    expect(shows("Edit Payment")).toBe(true);
  });

  it("opens a reminder's series on the day of the month being looked at", async () => {
    const owned = { ...power, user_id: "u-1", day_changes: [{ from: "2026-12-01", day: 10 }] };
    const fetch = stubFetch((url, init) => (init?.method ? null : url === "/api/recurring?filter=all" ? [owned] : lists[url]));
    await render();
    await click("Next month");
    await click("Power10 Dec Thu");
    await click("Edit the whole series");
    expect(field({ type: "number" }).props.value).toBe("10");
    await type({ type: "number" }, "24");
    await submit();
    expect(sent(fetch)).toMatchObject({ url: "/api/recurring/r-1", body: { day_of_month: 24, day_changes: [] } });
  });

  it("says whose payment each report row is", async () => {
    const zeynep = { id: "u-2", name: "Zeynep", email: "z@example.com", color: null };
    const members = [{ team_id: "home", user_id: "u-2", role: "member", joined_at: "", user: zeynep }];
    stubFetch((url) => (url === "/api/teams" ? [{ ...home, members }] : lists[url]));
    await render();
    const named = (name: string) => texts().filter((text) => text === name).length;
    const before = [named("You"), named("Zeynep")];
    await click("Reports");
    expect([named("You"), named("Zeynep")]).toEqual(before.map((n) => n + 1));
  });

  it("takes what was typed in the short form to the full one", async () => {
    const fetch = serve();
    await render();
    await click("Loan10 Nov Tue");
    await click("Edit this installment");
    await type({ inputMode: "decimal" }, "90");
    await type({ type: "date" }, "2026-11-12", 1);
    await click("Add another currency or reset");
    expect(field({ inputMode: "decimal" }).props.value).toBe("90");
    await submit();
    expect(sent(fetch)?.body).toEqual({ installment_index: 2, due_date: "2026-11-12", amounts: [{ currency: "TRY", amount: 90 }] });
  });

  it("keeps the choice to move the following ones too in the full form", async () => {
    const fetch = serve();
    await render();
    await click("Loan10 Nov Tue");
    await click("Edit this installment");
    await type({ type: "date" }, "2026-11-12", 1);
    await type({ type: "radio" }, "on", 1);
    await click("Add another currency or reset");
    await submit();
    expect(sent(fetch)).toMatchObject({ url: "/api/payments/p-1/day-forward", body: { day: 12 } });
  });

  it("shows every series and comes back to the month", async () => {
    serve();
    await render();
    await click("All series");
    expect(shows("Day 24 of every month")).toBe(true);
    await click("Back to the month");
    expect(shows("November 2026")).toBe(true);
  });

  it("offers another try when the payments do not load", async () => {
    const fetch = stubFetch(() => new Refused());
    await render();
    await click("Try again");
    expect(loads(fetch)).toBe(2);
  });
});
