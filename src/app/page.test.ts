import { describe, it, expect, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: null, status: "unauthenticated" }),
  signIn: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

import { LanguageProvider } from "@/lib/i18n";
import LandingPage from "./page";

describe("LandingPage", () => {
  it.each([
    ["en", "Privacy Policy"],
    ["tr", "Gizlilik Politikası"],
  ] as const)("links to the privacy policy in %s when signed out", (lang, label) => {
    const html = renderToStaticMarkup(
      createElement(LanguageProvider, { initialLang: lang }, createElement(LandingPage))
    );
    const links = [...html.matchAll(/<a [^>]*href="\/privacy"[^>]*>(.*?)<\/a>/g)].map((m) => m[1]);

    expect(links).toEqual([label]);
  });
});
