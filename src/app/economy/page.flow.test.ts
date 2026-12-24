import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";

vi.mock("react/jsx-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("react/jsx-dev-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("lucide-react", async (load) => (await import("@/test-utils/host")).noIcons(await load()));
vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: { user: { id: "u-1", name: "Test", email: "t@example.com" } }, status: "authenticated" }),
}));
const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push }),
  useSearchParams: () => new URLSearchParams("month=2026-11"),
}));
vi.mock("next/link", () => ({ default: () => null }));
vi.mock("@/components/PushToggle", () => ({ default: () => null }));

import EconomyPage from "./page";
import { LanguageProvider } from "@/lib/i18n";
import { button, click, field, mount, nodes, Refused, sent, shows, stubFetch, submit, textOf, type, unmount } from "@/test-utils/host";
import type { Asset, ExchangeRates, Team } from "@/types";

const rates: ExchangeRates = {
  USD: 1, TRY: 0.025, EUR: 1.2, GBP: 1.3, BILEZIK: 100, GRAM_ALTIN: 110, CEYREK_ALTIN: 180, YARIM_ALTIN: 360, TAM_ALTIN: 720,
  fetchedAt: "2026-12-01T10:00:00.000Z", goldError: null,
};
const asset = (over: Partial<Asset>): Asset => ({ id: "a-1", user_id: "u-1", team_id: null, bank_name: "Vault", currency: "GRAM_ALTIN", amount: 2, created_at: "", ...over });
const mine = asset({});
const other = asset({ id: "a-2", user_id: "u-2", currency: "TRY", amount: 4000, user: { id: "u-2", name: "Ece", email: "e@example.com" } as Asset["user"] });
const store = new Map<string, string>();
const AMOUNT = { inputMode: "decimal" };

const serve = (change: () => unknown = () => ({})) =>
  stubFetch((url, init) => (init?.method ? change() : url === "/api/assets" ? [mine, other] : url === "/api/exchange-rates" ? rates : []));
const render = () => mount(createElement(LanguageProvider, { initialLang: "en" }, createElement(EconomyPage)));

beforeEach(() => {
  store.clear();
  store.set("economy_rates", JSON.stringify(rates));
  store.set("economy_preferred_currency", "TRY");
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
});
afterEach(unmount);

describe("Economy", () => {
  it("adds the assets up in the saved currency and remembers a new one", async () => {
    serve();
    await render();
    // 2 grams at 110 USD, 40 lira to the dollar, and 4000 lira.
    expect(shows("₺12,800.00")).toBe(true);
    await click("USD");
    expect(shows("$320.00")).toBe(true);
    expect(store.get("economy_preferred_currency")).toBe("USD");
  });

  it("shows no total before there are rates, and keeps the fetched ones", async () => {
    store.delete("economy_rates");
    serve();
    await render();
    expect(shows("₺12,800.00")).toBe(false);
    await click("Refresh Rates");
    expect(shows("₺12,800.00")).toBe(true);
    expect(JSON.parse(store.get("economy_rates")!)).toEqual(rates);
  });

  it("keeps the old rates when new ones cannot be fetched", async () => {
    serve();
    await render();
    stubFetch(() => new Refused());
    await click("Refresh Rates");
    expect(shows("₺12,800.00")).toBe(true);
    expect(nodes("p").some((n) => String(n.props.className).includes("text-late"))).toBe(true);
  });

  it("offers another try instead of an empty list when the assets do not load", async () => {
    const fetch = stubFetch((url) => (url === "/api/assets" ? new Refused() : url === "/api/exchange-rates" ? rates : []));
    await render();
    expect(shows("Could not load")).toBe(true);
    expect(shows("No assets yet")).toBe(false);
    await click("Try again");
    expect(fetch.mock.calls.filter(([url]) => url === "/api/assets")).toHaveLength(2);
  });

  it("shows every team's assets again when the filtered team is gone", async () => {
    const home: Team = { id: "home", name: "Home", created_by: "u-1", created_at: "", members: [] };
    const shared = asset({ id: "a-3", team_id: "home", bank_name: "Safe", currency: "TRY", amount: 500 });
    let teams = [home];
    stubFetch((url, init) => {
      if (init?.method) return (teams = []);
      return url === "/api/assets" ? [mine, shared] : url === "/api/exchange-rates" ? rates : url === "/api/teams" ? teams : [];
    });
    await render();
    await click("Home");
    expect(shows("Vault")).toBe(false);
    await click("Teams");
    await type({ placeholder: "New team name…" }, "Work");
    await submit();
    expect(shows("Vault")).toBe(true);
    expect(shows("Safe")).toBe(true);
    expect(button("All").props["aria-pressed"]).toBe(true);
  });

  it("opens the update page", async () => {
    serve();
    await render();
    await click("Update amounts");
    expect(push).toHaveBeenCalledWith("/economy/update");
  });

  it("offers no update page to somebody without assets of their own", async () => {
    stubFetch((url) => (url === "/api/assets" ? [other] : []));
    await render();
    expect(shows("Update amounts")).toBe(false);
  });

  it("says when an amount was last updated, and nothing when that is unknown", async () => {
    stubFetch((url) => (url === "/api/assets" ? [{ ...mine, checked_at: new Date().toISOString() }, other] : []));
    await render();
    expect(nodes("span").filter((n) => textOf(n.props.children).startsWith("Updated"))).toHaveLength(1);
    expect(shows("Updated today")).toBe(true);
  });

  it("lets only the owner edit an asset, reading grams with a comma", async () => {
    const fetch = serve();
    await render();
    expect(nodes("button").filter((n) => String(n.props["aria-label"]).startsWith("Edit "))).toHaveLength(1);
    await click("Edit Gram Gold, 2 gr");
    await type(AMOUNT, "12,345");
    await submit();
    expect(sent(fetch)).toEqual({ url: "/api/assets/a-1", method: "PATCH", body: { bank_name: "Vault", amount: 12.345 } });
  });

  it("keeps the edit open with the reason when the change is refused", async () => {
    const fetch = serve(() => new Refused({ error: "Forbidden" }));
    await render();
    await click("Edit Gram Gold, 2 gr");
    await type(AMOUNT, "3");
    await submit();
    expect(sent(fetch)).toMatchObject({ url: "/api/assets/a-1", method: "PATCH" });
    expect(shows("Forbidden")).toBe(true);
    expect(nodes("button").some((n) => textOf(n.props.children) === "Delete")).toBe(true);
  });

  it("renames an asset whose amount is 0", async () => {
    const fetch = stubFetch((url, init) => (!init?.method && url === "/api/assets" ? [{ ...mine, amount: 0 }] : []));
    await render();
    await click("Edit Gram Gold, 0 gr");
    await type({ type: "text" }, "Safe");
    await submit();
    expect(sent(fetch)).toMatchObject({ method: "PATCH", body: { bank_name: "Safe", amount: 0 } });
  });

  it("refuses an edit whose amount cannot be read", async () => {
    const fetch = serve();
    await render();
    await click("Edit Gram Gold, 2 gr");
    await type(AMOUNT, "abc");
    await submit();
    expect(sent(fetch)).toBeUndefined();
    expect(shows("Enter an amount, 0 or more")).toBe(true);
  });

  it("deletes an asset only after it is confirmed", async () => {
    const fetch = serve();
    await render();
    await click("Edit Gram Gold, 2 gr");
    await click("Delete");
    expect(sent(fetch)).toBeUndefined();
    await click("Delete");
    expect(sent(fetch)).toMatchObject({ url: "/api/assets/a-1", method: "DELETE" });
  });

  it("adds money to a bank, reading a grouped amount, and refuses an empty one", async () => {
    const fetch = serve();
    await render();
    await click("Vault: Add Asset");
    expect(field({ type: "text" }).props.value).toBe("Vault");
    await submit();
    expect(sent(fetch)).toBeUndefined();
    expect(shows("Amount must be greater than 0")).toBe(true);
    await type(AMOUNT, "12.480,50");
    await submit();
    expect(sent(fetch)).toMatchObject({ url: "/api/assets", method: "POST", body: { bank_name: "Vault", currency: "USD", amount: 12480.5 } });
  });

  it("keeps the gold prices open when one cannot be read", async () => {
    serve();
    await render();
    await click("Enter the gold price manually");
    await type({ inputMode: "decimal" }, "6500 TL");
    await submit();
    expect(shows("Amount must be greater than 0")).toBe(true);
    expect(shows("Enter Gold Prices")).toBe(true);
  });

  it("turns typed gold prices into rates", async () => {
    serve();
    await render();
    await click("Enter the gold price manually");
    const grams = [...nodes("input")].findIndex((n) => n.props.value === "4400");
    await type(AMOUNT, "8.800", grams);
    await submit();
    expect(shows("₺21,600.00")).toBe(true);
  });
});
