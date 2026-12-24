import { afterEach, expect, it, vi } from "vitest";
import { createElement } from "react";

vi.mock("react/jsx-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("react/jsx-dev-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("lucide-react", async (load) => (await import("@/test-utils/host")).noIcons(await load()));
const router = vi.hoisted(() => ({ push: () => undefined, replace: () => undefined }));
vi.mock("next/navigation", () => ({ useRouter: () => router, useParams: () => ({ id: "e1" }) }));
vi.mock("next-auth/react", () => ({ useSession: () => ({ data: { user: { id: "u1" } }, status: "authenticated" }) }));
vi.mock("next/link", () => ({ default: () => null }));
vi.mock("@/components/SiteHeader", () => ({ default: () => null }));
vi.mock("@/components/events/ExpenseForm", () => ({ default: () => null }));
vi.mock("@/components/events/SettleUp", () => ({ default: () => null }));
vi.mock("@/components/events/Participants", () => ({ default: () => null }));
const shareText = vi.hoisted(() => vi.fn<(text: string) => Promise<string>>(async () => "shared"));
vi.mock("@/lib/share-text", () => ({ shareText }));

import EventPage from "@/app/events/[id]/page";
import { LanguageProvider } from "@/lib/i18n";
import { click, mount, stubFetch, unmount } from "@/test-utils/host";

const person = (id: string, display_name: string) => ({ id, event_id: "e1", user_id: null, display_name, created_at: "" });
const event = {
  id: "e1", name: "Trip", event_date: null, created_by: "u1", status: "open", created_at: "",
  participants: [person("p1", "Ann"), person("p2", "Ben")],
  expenses: [{
    id: "x1", event_id: "e1", description: "Dinner", amount_minor: 1000, currency: "TRY", paid_by: "p1", spent_on: "2026-01-01", created_by: "u1", created_at: "",
    shares: [{ participant_id: "p2", amount_minor: 1000 }],
  }],
  settlements: [],
};

afterEach(unmount);

it("shares the event the page has loaded", async () => {
  stubFetch(() => event);
  await mount(createElement(LanguageProvider, { initialLang: "en" }, createElement(EventPage)));
  await click("Share");
  expect(shareText.mock.lastCall![0]).toMatch(/^Trip: [^]*Ben → Ann: TRY\s10\.00/);
});
