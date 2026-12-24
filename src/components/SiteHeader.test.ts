import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";

vi.mock("react/jsx-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("react/jsx-dev-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("lucide-react", async (load) => (await import("@/test-utils/host")).noIcons(await load()));
vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: { user: { id: "u-1", name: "Test", email: "t@example.com" } }, status: "authenticated" }),
}));
const links = vi.hoisted(() => [] as string[]);
vi.mock("next/link", () => ({ default: ({ href }: { href: string }) => (links.push(href), null) }));
vi.mock("@/components/PushToggle", () => ({ default: () => null }));
vi.mock("@/components/ThemePicker", () => ({ default: () => null }));

import SiteHeader from "@/components/SiteHeader";
import { LanguageProvider } from "@/lib/i18n";
import { button, click, mount, nodes, shows, unmount } from "@/test-utils/host";

const render = (onTeams?: () => void) =>
  mount(createElement(LanguageProvider, { initialLang: "en" }, createElement(SiteHeader, { active: "dashboard", onTeams })));
const menu = () => nodes("div").find((n) => n.props.id === "account-menu")!;

afterEach(unmount);

describe("SiteHeader", () => {
  it("keeps the account menu closed, sign-out included, until the avatar is pressed", async () => {
    await render();
    expect(menu().props.hidden).toBe(true);
    expect(shows("Sign out")).toBe(false);
    await click("Account menu");
    expect(menu().props.hidden).toBe(false);
    expect(shows("Sign out")).toBe(true);
    expect(shows("t@example.com")).toBe(true);
  });

  it("offers the privacy policy and deleting the account in the account menu", async () => {
    await render();
    expect(shows("Delete my account")).toBe(false);
    await click("Account menu");
    expect(links).toContain("/privacy#en");
    expect(shows("Delete my account")).toBe(true);
  });

  it("scrolls the account menu when the screen is too low for it, such as a phone held sideways", async () => {
    await render();
    expect(menu().props.className).toMatch(/max-h-\[calc\(100dvh-\d+px\)\] .*overflow-y-auto/);
    expect(menu().props.className).not.toContain("overflow-hidden");
  });

  it("keeps one menu open at a time", async () => {
    await render();
    await click("Account menu");
    await click("Menu");
    expect(menu().props.hidden).toBe(true);
    expect(button("Menu").props["aria-expanded"]).toBe(true);
    await click("Account menu");
    expect(button("Menu").props["aria-expanded"]).toBe(false);
  });

  it("switches the language from the account menu", async () => {
    await render();
    await click("Account menu");
    await click("Language");
    expect(shows("Çıkış yap")).toBe(true);
  });

  it("offers teams only on the pages that can open them", async () => {
    await render();
    expect(shows("Teams")).toBe(false);
    await unmount();
    const onTeams = vi.fn();
    await render(onTeams);
    await click("Teams");
    expect(onTeams).toHaveBeenCalledTimes(1);
  });
});
