import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRequire } from "node:module";
import { act, createElement } from "react";
import type { Asset, Team } from "@ptracker/shared/types";

const state = vi.hoisted(() => ({
  pressables: [] as { accessibilityHint?: string; onPress: () => void; children?: unknown }[],
  texts: [] as unknown[],
}));

vi.mock("react-native", async () => {
  const { Fragment, createElement: h } = await import("react");
  const pass = ({ children }: { children?: unknown }) => h(Fragment, null, children as never);
  return {
    Pressable: (props: (typeof state.pressables)[number] & { children?: unknown }) => {
      state.pressables.push(props);
      return h(Fragment, null, props.children as never);
    },
    Text: ({ children }: { children?: unknown }) => {
      state.texts.push(children);
      return null;
    },
    View: pass,
  };
});
vi.mock("@ptracker/shared/i18n", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ptracker/shared/i18n")>();
  const t = actual.translationsFor("en");
  return { ...actual, useLang: () => ({ lang: "en", t }) };
});
vi.mock("@/components/ui/icon", () => ({ Icon: () => null }));

import { BankGroup } from "@/components/bank-group";
import { translationsFor } from "@ptracker/shared/i18n";

interface Root {
  render(node: unknown): void;
  unmount(): void;
}
const { createRoot } = createRequire(import.meta.url)("react-dom/client") as {
  createRoot: (container: unknown) => Root;
};

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;

function container() {
  const listeners = { addEventListener: () => undefined, removeEventListener: () => undefined };
  return { nodeType: 1, nodeName: "DIV", tagName: "DIV", ownerDocument: { nodeType: 9, ...listeners }, ...listeners };
}

const asset = (over: Partial<Asset>): Asset => ({
  id: "a-1", user_id: "u1", team_id: null, bank_name: "Garanti", currency: "TRY", amount: 1000, created_at: "", ...over,
});
const team: Team = {
  id: "t-1", name: "Ev", created_by: "u2", created_at: "",
  members: [
    { team_id: "t-1", user_id: "u1", role: "member", joined_at: "" },
    { team_id: "t-1", user_id: "u2", role: "owner", joined_at: "" },
  ],
};
const onEdit = vi.fn();
const onAdd = vi.fn();

async function render(assets: Asset[]) {
  state.pressables = [];
  state.texts = [];
  root = createRoot(container());
  await act(async () =>
    root?.render(
      createElement(BankGroup, {
        bankName: "Garanti", assets, rates: null, preferredCurrency: "TRY", currentUserId: "u1", teams: [team],
        onEdit, onAdd,
      })
    )
  );
}

const textOf = (node: unknown): string => {
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (typeof node === "string") return node;
  if (!node || typeof node !== "object" || !("props" in node)) return "";
  return textOf((node as { props: { children?: unknown } }).props.children);
};

const texts = () => state.texts.map(textOf);

const editRows = () => state.pressables.filter((p) => p.accessibilityHint === translationsFor("en").editAsset);

beforeEach(() => {
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
  onEdit.mockClear();
  onAdd.mockClear();
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.unstubAllGlobals();
});

describe("BankGroup onEdit gate", () => {
  it("renders a teammate's asset the user cannot manage as a plain row", async () => {
    await render([asset({ id: "a-2", user_id: "u2", team_id: "t-1" })]);
    expect(editRows()).toEqual([]);
  });

  it("opens the user's own asset for editing on press", async () => {
    const mine = asset({});
    await render([mine, asset({ id: "a-2", user_id: "u2", team_id: "t-1" })]);
    expect(editRows()).toHaveLength(1);
    editRows()[0].onPress();
    expect(onEdit).toHaveBeenCalledWith(mine);
  });
});

describe("BankGroup add to bank", () => {
  it("adds an asset to the expanded bank", async () => {
    await render([asset({})]);
    const add = state.pressables.find((p) => textOf(p.children) === `+ ${translationsFor("en").addAsset}`);
    if (!add) throw new Error("no add button");
    add.onPress();
    expect(onAdd).toHaveBeenCalledWith("Garanti");
  });
});

describe("AssetRow labels", () => {
  it("names a fiat asset by its currency and the user's own one as theirs", async () => {
    await render([asset({ user: { id: "u1", email: "me@example.com", name: "Tolga", avatar_url: null, created_at: "" } })]);
    expect(texts()).toContain("Turkish Lira");
    expect(texts()).toContain("You");
    expect(texts()).not.toContain("Tolga");
  });

  it("names a gold asset by its gold type and someone else's one by the owner", async () => {
    await render([
      asset({
        id: "a-2", user_id: "u2", team_id: "t-1", currency: "GRAM_ALTIN", amount: 5,
        user: { id: "u2", email: "ayse@example.com", name: "Ayse", avatar_url: null, created_at: "" },
      }),
    ]);
    expect(texts()).toContain("Gram Gold");
    expect(texts()).toContain("Ayse");
    expect(texts()).not.toContain("You");
  });

  it("says when an amount was last updated, and nothing when that is unknown", async () => {
    await render([asset({ checked_at: new Date().toISOString() })]);
    expect(state.texts.flat().join("")).toContain("Updated today");
  });

  it("shows no update date for an asset without one", async () => {
    await render([asset({ checked_at: null })]);
    expect(state.texts.flat().join("")).not.toContain("Updated");
  });
});
