import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";

vi.mock("react/jsx-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("react/jsx-dev-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("lucide-react", async (load) => (await import("@/test-utils/host")).noIcons(await load()));
const auth = vi.hoisted(() => ({ status: "authenticated" }));
vi.mock("next-auth/react", () => ({ useSession: () => ({ data: { user: { id: "u-1" } }, status: auth.status }) }));
const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("next/link", () => ({ default: () => null }));
vi.mock("@/components/SiteHeader", () => ({ default: () => null }));

import UpdateAmounts from "./page";
import { LanguageProvider } from "@/lib/i18n";
import { button, click, field, mount, nodes, Refused, run, sent, shows, stubFetch, submit, type, unmount } from "@/test-utils/host";
import type { Asset } from "@/types";

const asset = (over: Partial<Asset>): Asset => ({
  id: "a-1", user_id: "u-1", team_id: null, bank_name: "Vault", currency: "TRY", amount: 1500, created_at: "", checked_at: null, ...over,
});
const lira = asset({});
const gold = asset({ id: "a-2", bank_name: "Safe", currency: "GRAM_ALTIN", amount: 12.345 });
const hers = asset({ id: "a-3", user_id: "u-2", bank_name: "Hers" });
const LIRA = { "aria-label": "Vault, Turkish Lira" };
const GOLD = { "aria-label": "Safe, Gram Gold" };

const home = {
  id: "t-1", name: "Home", created_by: "u-1", created_at: "",
  members: [{ team_id: "t-1", user_id: "u-1", role: "owner", joined_at: "" }, { team_id: "t-1", user_id: "u-2", role: "member", joined_at: "", user: { name: "Hers" } }],
};

let list: Asset[] = [];
const serve = (change: () => unknown = () => null) => stubFetch((_url, init) => (init?.method ? change() : list));
const render = () => mount(createElement(LanguageProvider, { initialLang: "en" }, createElement(UpdateAmounts)));

beforeEach(() => {
  vi.clearAllMocks();
  auth.status = "authenticated";
  list = [lira, gold, hers];
});
afterEach(unmount);

describe("Update amounts", () => {
  it("lists only my own assets with their amounts", async () => {
    serve();
    await render();
    expect(nodes("input").map((n) => n.props.value)).toEqual(["1500", "12.3450"]);
    expect(shows("Hers")).toBe(false);
  });

  it("saves every row at once, with an amount only where one was typed, and goes back", async () => {
    const fetch = serve();
    await render();
    await type(LIRA, "2.750,5");
    await submit();
    expect(sent(fetch)).toEqual({
      url: "/api/assets", method: "PATCH", body: { items: [{ id: "a-1", amount: 2750.5 }, { id: "a-2" }] },
    });
    expect(router.push).toHaveBeenCalledWith("/economy");
  });

  it("marks the row it cannot read and sends nothing", async () => {
    const fetch = serve();
    await render();
    await type(GOLD, "");
    await submit();
    expect(sent(fetch)).toBeUndefined();
    expect(field(GOLD).props["aria-invalid"]).toBe(true);
    expect(field(LIRA).props["aria-invalid"]).toBe(false);
    expect(shows("Enter an amount, 0 or more")).toBe(true);
    await type(GOLD, "3");
    expect(field(GOLD).props["aria-invalid"]).toBe(false);
  });

  it("loads the list again when it changed, and keeps what was typed", async () => {
    const fetch = serve(() => {
      list = [lira];
      return new Refused({ error: "The asset list has changed" });
    });
    await render();
    await type(LIRA, "9");
    await submit();
    expect(shows("The list has changed, so nothing was saved. Check it and save again.")).toBe(true);
    expect(nodes("input").map((n) => n.props.value)).toEqual(["9"]);
    expect(router.push).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("keeps the typed amounts when the save fails", async () => {
    serve(() => new Refused());
    await render();
    await type(LIRA, "9");
    await submit();
    expect(field(LIRA).props.value).toBe("9");
    expect(shows("Could not update")).toBe(true);
    expect(button("Save").props.disabled).toBe(false);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("sends one request for a double press", async () => {
    let finish: (v: unknown) => void = () => undefined;
    const fetch = serve(() => new Promise((resolve) => (finish = resolve)));
    await render();
    const save = nodes("form").at(-1)!.props.onSubmit as (e: unknown) => void;
    save({ preventDefault: () => undefined });
    save({ preventDefault: () => undefined });
    await vi.waitFor(() => expect(sent(fetch)).toBeDefined());
    expect(fetch.mock.calls.filter(([, init]) => init?.method === "PATCH")).toHaveLength(1);
    finish(null);
  });

  it("stays on the page the person moved to while the save was running", async () => {
    let finish: (v: unknown) => void = () => undefined;
    const fetch = serve(() => new Promise((resolve) => (finish = resolve)));
    await render();
    const save = nodes("form").at(-1)!.props.onSubmit as (e: unknown) => Promise<void>;
    const saved = save({ preventDefault: () => undefined });
    await vi.waitFor(() => expect(sent(fetch)).toBeDefined());
    await unmount();
    finish(null);
    await saved;
    expect(router.push).not.toHaveBeenCalled();
  });

  it("shows when an amount was last updated", async () => {
    list = [asset({ checked_at: new Date().toISOString() })];
    serve();
    await render();
    expect(shows("Updated today")).toBe(true);
  });

  it("adds a new bank from here, and keeps the amounts typed so far", async () => {
    const silver = asset({ id: "a-9", bank_name: "Harbor", currency: "USD", amount: 40 });
    const fetch = stubFetch((url, init) => {
      if (init?.method) list = [...list, silver];
      return url === "/api/teams" ? [] : list;
    });
    await render();
    await type(LIRA, "9");
    await click("Add a new bank or asset");
    await type({ placeholder: "e.g. Chase, HSBC, Gold Safe" }, "Harbor");
    await type({ placeholder: "0,00" }, "40");
    await submit();
    expect(sent(fetch)).toMatchObject({ url: "/api/assets", method: "POST", body: { bank_name: "Harbor", amount: 40 } });
    expect(nodes("form")).toHaveLength(1);
    expect(field(LIRA).props.value).toBe("9");
    expect(field({ "aria-label": "Harbor, US Dollar" }).props.value).toBe("40");
    expect(router.push).not.toHaveBeenCalled();
  });

  it.each([
    ["are refused", () => new Refused({ error: "Unauthorized" })],
    ["cannot be reached", () => Promise.reject(new Error("offline"))],
  ])("still adds a personal asset when my teams %s", async (_why, teams: () => unknown) => {
    const fetch = stubFetch((url, init) => {
      if (init?.method) list = [...list, asset({ id: "a-9", bank_name: "Harbor", currency: "USD", amount: 40 })];
      return url === "/api/teams" ? teams() : list;
    });
    await render();
    await click("Add a new bank or asset");
    expect(fetch).toHaveBeenCalledWith("/api/teams");
    await type({ placeholder: "e.g. Chase, HSBC, Gold Safe" }, "Harbor");
    await type({ placeholder: "0,00" }, "40");
    await submit();
    expect(sent(fetch)).toEqual({
      url: "/api/assets", method: "POST", body: { bank_name: "Harbor", currency: "USD", amount: 40, team_id: null },
    });
    expect(field({ "aria-label": "Harbor, US Dollar" }).props.value).toBe("40");
  });

  it("ignores a late list from before a newer load", async () => {
    const late: ((v: unknown) => void)[] = [];
    let slow = false;
    stubFetch((url, init) => {
      if (init?.method) return null;
      if (url === "/api/teams") return [];
      return slow ? new Promise((resolve) => late.push(resolve)) : list;
    });
    await render();
    slow = true;
    for (const bank of ["One", "Two"]) {
      await click("Add a new bank or asset");
      await type({ placeholder: "e.g. Chase, HSBC, Gold Safe" }, bank);
      await type({ placeholder: "0,00" }, "40");
      await submit();
    }
    expect(late).toHaveLength(2);
    await run(() => late[1]([lira, gold]));
    await run(() => late[0]([asset({ bank_name: "Deleted" })]));
    expect(nodes("input").map((n) => n.props["aria-label"])).toEqual([LIRA["aria-label"], GOLD["aria-label"]]);
  });

  it("offers my teams when adding, but not their members, whose assets are not on this page", async () => {
    stubFetch((url) => (url === "/api/teams" ? [home] : list));
    await render();
    await click("Add a new bank or asset");
    await click("Home");
    expect(shows("Hers")).toBe(false);
  });

  it("does not let an asset be added while the amounts are being saved", async () => {
    let finish: (v: unknown) => void = () => undefined;
    serve(() => new Promise((resolve) => (finish = resolve)));
    await render();
    const save = nodes("form").at(-1)!.props.onSubmit as (e: unknown) => unknown;
    await run(() => void save({ preventDefault: () => undefined }));
    expect(button("Add a new bank or asset").props.disabled).toBe(true);
    await run(() => finish(null));
  });

  it("shows a loading sign, not an empty page, until the list is there", async () => {
    stubFetch(() => new Promise(() => undefined));
    await render();
    expect(nodes("div").some((n) => n.props.role === "status")).toBe(true);
    expect(shows("No assets yet")).toBe(false);
  });

  it("offers another try when the list does not load", async () => {
    stubFetch(() => new Refused());
    await render();
    expect(nodes("form")).toHaveLength(0);
    serve();
    await click("Try again");
    expect(nodes("input")).toHaveLength(2);
  });

  it("says so when there is nothing to update", async () => {
    list = [hers];
    serve();
    await render();
    expect(shows("No assets yet")).toBe(true);
    expect(nodes("form")).toHaveLength(0);
    expect(button("Add a new bank or asset").props.disabled).toBe(false);
  });

  it("sends a signed-out visitor to the sign-in page", async () => {
    auth.status = "unauthenticated";
    const fetch = serve();
    await render();
    expect(router.replace).toHaveBeenCalledWith("/");
    expect(fetch).not.toHaveBeenCalled();
  });
});
