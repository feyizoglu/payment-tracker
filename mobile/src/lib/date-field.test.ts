import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRequire } from "node:module";
import { act, createElement } from "react";

type PickerProps = {
  value: Date;
  display: string;
  locale: string;
  onChange: (event: { type: string }, picked?: Date) => void;
};

const state = vi.hoisted(() => ({
  platform: { OS: "android" as string },
  press: null as null | (() => void),
  picker: null as null | PickerProps,
}));

vi.mock("react-native", async () => {
  const { Fragment, createElement: h } = await import("react");
  return {
    Platform: state.platform,
    Pressable: ({ onPress, children }: { onPress: () => void; children?: unknown }) => {
      state.press = onPress;
      return h(Fragment, null, children as never);
    },
    Text: () => null,
  };
});
vi.mock("@ptracker/shared/i18n", () => ({ localeFor: (lang: string) => `locale-${lang}`, useLang: () => ({ lang: "tr" }) }));
vi.mock("@/components/ui/field", async () => {
  const { Fragment, createElement: h } = await import("react");
  return {
    Field: ({ children }: { children?: unknown }) => {
      state.picker = null;
      return h(Fragment, null, children as never);
    },
    inputBoxClass: "",
  };
});
vi.mock("@/components/ui/icon", () => ({ Icon: () => null }));
vi.mock("@react-native-community/datetimepicker", () => ({
  default: (props: PickerProps) => {
    state.picker = props;
    return null;
  },
}));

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

async function render(os: string) {
  state.platform.OS = os;
  state.press = null;
  state.picker = null;
  vi.resetModules();
  const { DateField } = await import("@/components/ui/date-field");
  const onChange = vi.fn();
  root = createRoot(container());
  await act(async () => root?.render(createElement(DateField, { label: "Date", value: "2026-01-10", onChange })));
  return onChange;
}

async function press() {
  await act(async () => state.press?.());
}

async function pick(type: string, picked?: Date) {
  await act(async () => state.picker?.onChange({ type }, picked));
}

beforeEach(() => {
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.unstubAllGlobals();
});

describe("DateField on iOS", () => {
  it("reports a picked date and keeps the inline calendar open", async () => {
    const onChange = await render("ios");
    await press();
    expect(state.picker?.display).toBe("inline");
    // The app language, not the phone's.
    expect(state.picker?.locale).toBe("locale-tr");
    await pick("set", new Date(2026, 2, 5));
    expect(onChange).toHaveBeenCalledWith("2026-03-05");
    expect(state.picker).not.toBeNull();
  });

  it("closes the calendar on a second tap on the field", async () => {
    await render("ios");
    await press();
    expect(state.picker).not.toBeNull();
    await press();
    expect(state.picker).toBeNull();
  });
});

describe("DateField on Android", () => {
  it("reports a picked date and closes the dialog", async () => {
    const onChange = await render("android");
    await press();
    expect(state.picker?.display).toBe("default");
    await pick("set", new Date(2026, 2, 5));
    expect(onChange).toHaveBeenCalledWith("2026-03-05");
    expect(state.picker).toBeNull();
  });

  it("closes the dialog without a change when it is dismissed", async () => {
    const onChange = await render("android");
    await press();
    await pick("dismissed", new Date(2026, 0, 10));
    expect(onChange).not.toHaveBeenCalled();
    expect(state.picker).toBeNull();
  });

  it("keeps the dialog open on a second tap on the field", async () => {
    await render("android");
    await press();
    await press();
    expect(state.picker).not.toBeNull();
  });
});
