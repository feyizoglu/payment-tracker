import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";

vi.mock("react/jsx-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("react/jsx-dev-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
vi.mock("lucide-react", async (load) => (await import("@/test-utils/host")).noIcons(await load()));

import ImposterSetupForm from "./ImposterSetupForm";
import { LanguageProvider } from "@/lib/i18n";
import { DEFAULT_SETUP, type ImposterSetup } from "@/lib/imposter";
import { button, click, mount, shows, unmount } from "@/test-utils/host";

const onChange = vi.fn();
const onStart = vi.fn();
const valid: ImposterSetup = { ...DEFAULT_SETUP, players: ["Ann", "Bob", "Cem"] };
const render = (value: ImposterSetup) =>
  mount(createElement(LanguageProvider, { initialLang: "en" }, createElement(ImposterSetupForm, { value, onChange, onStart })));

beforeEach(() => vi.clearAllMocks());
afterEach(unmount);

describe("ImposterSetupForm", () => {
  it("starts from the same screen, with the rules in one line", async () => {
    await render({ ...valid, timerMinutes: 3 });
    expect(shows("3 players")).toBe(true);
    expect(shows("Mixed words, 1 imposter, 3 min")).toBe(true);
    await click("Start");
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it("opens the rules on request and closes them again", async () => {
    await render(valid);
    expect(shows("Category")).toBe(false);
    await click("Change");
    await click("Food");
    expect(onChange).toHaveBeenCalledWith({ ...valid, category: "food" });
    await click("Close");
    expect(shows("Category")).toBe(false);
  });

  it("says what blocks the start, a closed rule included", async () => {
    await render({ ...valid, players: ["Ann", ""], imposterCount: 2 });
    for (const error of ["Add at least 3 players", "Every player needs a name", "Too many imposters for this many players"]) expect(shows(error)).toBe(true);
    expect(button("Start").props.disabled).toBe(true);
  });
});
