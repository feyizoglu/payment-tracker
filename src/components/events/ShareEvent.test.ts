import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";

vi.mock("react/jsx-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("react/jsx-dev-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("lucide-react", async (load) => (await import("@/test-utils/host")).noIcons(await load()));
const shareText = vi.hoisted(() => vi.fn<(text: string) => Promise<string>>());
vi.mock("@/lib/share-text", () => ({ shareText }));

import ShareEvent from "@/components/events/ShareEvent";
import { LanguageProvider } from "@/lib/i18n";
import { click, field, mount, nodes, run, shows, unmount } from "@/test-utils/host";
import type { EventDetail } from "@/types";

const person = (id: string, display_name: string) => ({ id, event_id: "e1", user_id: null, display_name, created_at: "" });
const event = {
  id: "e1", name: "Trip", event_date: null, created_by: "p1", status: "closed", created_at: "",
  participants: [person("p1", "Ann"), person("p2", "Ben")],
  expenses: [{
    id: "x1", event_id: "e1", description: "Dinner", amount_minor: 1000, currency: "TRY", paid_by: "p1", spent_on: "", created_by: null, created_at: "",
    shares: [{ participant_id: "p2", amount_minor: 1000 }],
  }],
  settlements: [],
} as EventDetail;
const render = (shown = event) =>
  mount(createElement(LanguageProvider, { initialLang: "en" }, createElement(ShareEvent, { event: shown })));

beforeEach(() => void shareText.mockReset().mockResolvedValue("shared"));
afterEach(unmount);

describe("ShareEvent", () => {
  it("shares who pays whom, with the expenses only when asked", async () => {
    await render();
    await click("Share");
    expect(shareText.mock.lastCall![0]).toMatch(/Ben → Ann: TRY\s10\.00/);
    expect(shareText.mock.lastCall![0]).not.toContain("Dinner");
    await run(() => (field({ type: "checkbox" }).props.onChange as (e: unknown) => void)({ target: { checked: true } }));
    await click("Share");
    expect(shareText.mock.lastCall![0]).toContain("Dinner");
  });

  it("says when the text was copied and when sharing failed", async () => {
    await render();
    shareText.mockResolvedValue("copied");
    await click("Share");
    expect(shows("Copied, you can paste it into a message")).toBe(true);
    await run(() => (field({ type: "checkbox" }).props.onChange as (e: unknown) => void)({ target: { checked: true } }));
    expect(shows("Copied, you can paste it into a message")).toBe(false);
    shareText.mockResolvedValue("failed");
    await click("Share");
    expect(shows("Could not share")).toBe(true);
  });

  it("keeps the copied note with the text that was shared when the checkbox changes meanwhile", async () => {
    const copied = "Copied, you can paste it into a message";
    const tick = (checked: boolean) =>
      run(() => (field({ type: "checkbox" }).props.onChange as (e: unknown) => void)({ target: { checked } }));
    let finish!: (result: string) => void;
    shareText.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await render();
    await click("Share");
    await tick(true);
    await run(() => finish("copied"));
    expect(shows(copied)).toBe(false);
    await tick(false);
    expect(shows(copied)).toBe(true);
  });

  it("is hidden while nothing was spent or paid", async () => {
    await render({ ...event, expenses: [] });
    expect(nodes("button")).toEqual([]);
    await render({ ...event, expenses: [], settlements: [{ id: "s1", event_id: "e1", from_participant: "p2", to_participant: "p1", amount_minor: 500, currency: "TRY", created_by: null, created_at: "" }] });
    expect(nodes("button")).toHaveLength(1);
  });
});
