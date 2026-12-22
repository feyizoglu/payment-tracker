import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRequire } from "node:module";
import { act, createElement } from "react";
import type { Asset, Team } from "@ptracker/shared/types";

const state = vi.hoisted(() => ({
  pressables: [] as { accessibilityHint?: string; onPress: () => void }[],
}));

vi.mock("react-native", async () => {
  const { Fragment, createElement: h } = await import("react");
  const pass = ({ children }: { children?: unknown }) => h(Fragment, null, children as never);
  return {
    Pressable: (props: (typeof state.pressables)[number] & { children?: unknown }) => {
      state.pressables.push(props);
      return h(Fragment, null, props.children as never);
    },
    Text: () => null,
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

async function render(assets: Asset[]) {
  state.pressables = [];
  root = createRoot(container());
  await act(async () =>
    root?.render(
      createElement(BankGroup, {
        bankName: "Garanti", assets, rates: null, preferredCurrency: "TRY", currentUserId: "u1", teams: [team],
        onEdit, onAdd: vi.fn(),
      })
    )
  );
}

const editRows = () => state.pressables.filter((p) => p.accessibilityHint === translationsFor("en").editAsset);

beforeEach(() => {
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
  onEdit.mockClear();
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
