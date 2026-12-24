import { describe, it, expect, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const session = vi.hoisted(() => ({ status: "unauthenticated" }));

vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: null, status: session.status }),
  signIn: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

import { LanguageProvider } from "@/lib/i18n";
import LandingPage from "./page";

describe("LandingPage", () => {
  it.each([
    ["en", "Privacy Policy", "unauthenticated"],
    ["tr", "Gizlilik Politikası", "unauthenticated"],
    ["en", "Privacy Policy", "loading"],
  ] as const)("links to the privacy policy in %s (%s, %s)", (lang, label, status) => {
    session.status = status;
    const html = renderToStaticMarkup(
      createElement(LanguageProvider, { initialLang: lang }, createElement(LandingPage))
    );
    const links = [...html.matchAll(/<a [^>]*href="(\/privacy[^"]*)"[^>]*>(.*?)<\/a>/g)].map((m) => [m[1], m[2]]);

    expect(links).toEqual([[`/privacy#${lang}`, label]]);
  });
});
