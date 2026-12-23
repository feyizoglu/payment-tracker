import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";

vi.mock("react/jsx-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("react/jsx-dev-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));

import WebLanguageProvider, { LANG_KEY } from "@/components/WebLanguageProvider";
import { useLang } from "@/lib/i18n";
import { mount, run, unmount } from "@/test-utils/host";

type Context = ReturnType<typeof useLang>;
let current: Context;
const keep = (context: Context) => (current = context);
function Probe({ onRender }: { onRender: (context: Context) => void }) {
  onRender(useLang());
  return null;
}
const store = new Map<string, string>();
const html = { lang: "" };

beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
  vi.stubGlobal("document", { documentElement: html });
});
afterEach(unmount);

const render = () => mount(createElement(WebLanguageProvider, null, createElement(Probe, { onRender: keep })));

describe("WebLanguageProvider", () => {
  it("starts in English when nothing usable is saved", async () => {
    store.set(LANG_KEY, "de");
    await render();
    expect(current.lang).toBe("en");
  });

  it("restores the saved language and tells the document", async () => {
    store.set(LANG_KEY, "tr");
    await render();
    expect(current.lang).toBe("tr");
    expect(html.lang).toBe("tr");
  });

  it("saves a new choice", async () => {
    await render();
    await run(() => current.setLang("tr"));
    expect(store.get(LANG_KEY)).toBe("tr");
  });

  it("still switches when the browser refuses storage", async () => {
    const refuse = () => {
      throw new Error("denied");
    };
    vi.stubGlobal("localStorage", { getItem: refuse, setItem: refuse });
    await render();
    await run(() => current.setLang("tr"));
    expect(current.lang).toBe("tr");
  });
});
