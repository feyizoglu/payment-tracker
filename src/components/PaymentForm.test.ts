import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";

vi.mock("react/jsx-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("react/jsx-dev-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("lucide-react", async (load) => (await import("@/test-utils/host")).noIcons(await load()));

import PaymentForm from "@/components/PaymentForm";
import { LanguageProvider } from "@/lib/i18n";
import { button, click, mount, nodes, Refused, sent, shows, stubFetch, submit, type, unmount } from "@/test-utils/host";
import type { Team } from "@/types";

const team = {
  id: "home", name: "Home", created_by: "u-1", created_at: "",
  members: [
    { team_id: "home", user_id: "u-1", role: "owner" },
    { team_id: "home", user_id: "u-2", role: "member", user: { id: "u-2", name: "Ece", email: "e@example.com" } },
  ],
} as unknown as Team;
const calls = { onClose: vi.fn(), onCreated: vi.fn() };
const render = (defaultTeamId?: string) =>
  mount(
    createElement(
      LanguageProvider,
      { initialLang: "en" },
      createElement(PaymentForm, { teams: [team], currentUserId: "u-1", defaultTeamId, defaultDate: "2026-12-22", ...calls })
    )
  );
const AMOUNT = { inputMode: "decimal" };
const send = () => nodes("button").find((n) => n.props.type === "submit")!;

beforeEach(() => vi.clearAllMocks());
afterEach(unmount);

describe("PaymentForm", () => {
  it("says on its disabled button what is still missing", async () => {
    await render();
    expect(send().props).toMatchObject({ disabled: true, children: "Enter a payment name" });
    await type({ inputMode: undefined, type: "text" }, "Rug");
    expect(send().props).toMatchObject({ disabled: true, children: "Enter an amount" });
    await type(AMOUNT, "9.000,00");
    expect(send().props.disabled).toBe(false);
  });

  it("puts the plan in words and sends it", async () => {
    const fetch = stubFetch(() => ({}));
    await render();
    await type({ inputMode: undefined, type: "text" }, "Rug");
    await type(AMOUNT, "9.000,00");
    await type({ name: "bank" }, "garanti");
    await click("9");
    expect(shows("9 installments, ₺1,000.00 a month")).toBe(true);
    expect(shows("Last: August 2027")).toBe(true);
    await submit();
    expect(sent(fetch)).toMatchObject({
      url: "/api/payments",
      body: { name: "Rug", amount: 9000, currency: "TRY", start_date: "2026-12-22", total_installments: 9, bank: "garanti", team_id: null },
    });
    expect(calls.onCreated).toHaveBeenCalledTimes(1);
  });

  it("sends a monthly reminder without an amount, for another member", async () => {
    const fetch = stubFetch(() => ({}));
    await render("home");
    await click("Monthly recurring");
    await type({ inputMode: undefined, type: "text" }, "Power");
    await click("Ece");
    expect(shows("Day 22 of every month")).toBe(true);
    await submit();
    expect(sent(fetch)).toMatchObject({ url: "/api/recurring", body: { name: "Power", team_id: "home", target_user_id: "u-2" } });
  });

  it("adds a monthly payment with a fixed amount, shown in the plan while typing", async () => {
    const fetch = stubFetch(() => ({}));
    await render();
    await click("Monthly recurring");
    await type({ inputMode: undefined, type: "text" }, "Dues");
    await type({ inputMode: "decimal" }, "1.000");
    expect(shows("Day 22 of every month, ₺1,000.00")).toBe(true);
    await submit();
    expect(sent(fetch)).toMatchObject({ url: "/api/recurring", body: { name: "Dues", amount: 1000 } });
  });

  it("forgets the member when the team changes", async () => {
    await render("home");
    await click("Ece");
    await click("Personal");
    await click("Home");
    expect(button("Ece").props["aria-pressed"]).toBe(false);
  });

  it("stays open with the reason when it is refused", async () => {
    stubFetch(() => new Refused({ error: "Forbidden" }));
    await render();
    await type({ inputMode: undefined, type: "text" }, "Rug");
    await type(AMOUNT, "10");
    await submit();
    expect(shows("Forbidden")).toBe(true);
    expect(calls.onClose).not.toHaveBeenCalled();
  });
});
