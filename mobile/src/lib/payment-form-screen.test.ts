import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRequire } from "node:module";
import { act, createElement } from "react";

const state = vi.hoisted(() => ({
  texts: [] as unknown[],
  form: null as null | { submitLabel: string; disabled: boolean; onSubmit: () => void },
  params: {} as { date?: string; team?: string; teamName?: string },
  teams: async (): Promise<unknown[]> => [],
  pills: [] as { value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }[],
  post: vi.fn(async (_url: string, _body: unknown) => undefined),
  fields: {} as Record<string, { accessibilityLabel?: string; value: string; onChangeText: (v: string) => void }>,
  toggle: null as null | { onChange: (v: string) => void },
  endMonth: null as null | { onChange: (v: string) => void },
  quick: [] as { accessibilityState?: { selected: boolean }; onPress: () => void; children?: unknown }[],
  countInput: null as null | { value: string },
}));

vi.mock("react-native", async () => {
  const { Fragment, createElement: h } = await import("react");
  const pass = ({ children }: { children?: unknown }) => h(Fragment, null, children as never);
  return {
    Pressable: (props: (typeof state.quick)[number]) => {
      if (props.accessibilityState) state.quick.push(props);
      return h(Fragment, null, props.children as never);
    },
    Text: ({ children }: { children?: unknown }) => {
      state.texts.push(children);
      return null;
    },
    TextInput: (props: { value: string }) => {
      state.countInput = props;
      return null;
    },
    View: pass,
  };
});
vi.mock("expo-router", () => ({ router: { back: vi.fn() }, useLocalSearchParams: () => state.params }));
vi.mock("@ptracker/shared/i18n", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ptracker/shared/i18n")>();
  const t = actual.translationsFor("en");
  return { ...actual, useLang: () => ({ lang: "en", t }) };
});
vi.mock("@/lib/auth-context", () => {
  const auth = { api: { get: () => state.teams(), post: state.post }, user: { id: "u1" } };
  return { useAuth: () => auth };
});
vi.mock("@/components/ui/form-screen", async () => {
  const { Fragment, createElement: h } = await import("react");
  return {
    FormScreen: (props: { submitLabel: string; disabled: boolean; onSubmit: () => void; footer: unknown; children?: unknown }) => {
      state.form = props;
      return h(Fragment, null, props.footer as never, props.children as never);
    },
  };
});
vi.mock("@/components/ui/field", async () => {
  const { Fragment, createElement: h } = await import("react");
  return { Field: ({ children }: { children?: unknown }) => h(Fragment, null, children as never), inputBoxClass: "" };
});
vi.mock("@/components/ui/text-field", () => ({
  TextField: (props: { label?: string; value: string; onChangeText: (v: string) => void }) => {
    state.fields[props.label ?? "amount"] = props;
    return null;
  },
}));
vi.mock("@/components/ui/segmented-toggle", () => ({
  SegmentedToggle: (props: NonNullable<typeof state.toggle>) => {
    state.toggle = props;
    return null;
  },
}));
vi.mock("@/components/ui/month-field", () => ({
  MonthField: (props: NonNullable<typeof state.endMonth>) => {
    state.endMonth = props;
    return null;
  },
}));
vi.mock("@/components/ui/select-field", () => ({
  SelectField: (props: { label?: string; value: string; onChange: (v: string) => void }) => {
    state.fields[props.label ?? "currency"] = { value: props.value, onChangeText: props.onChange };
    return null;
  },
}));
vi.mock("@/components/ui/date-field", () => ({ DateField: () => null }));
vi.mock("@/components/ui/pills", () => ({ Pills: (props: (typeof state.pills)[number]) => {
    state.pills.push(props);
    return null;
  } }));

import PaymentFormScreen from "@/app/payment-form";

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

async function render() {
  root = createRoot(container());
  await act(async () => root?.render(createElement(PaymentFormScreen)));
}

async function change(update: () => void) {
  state.texts = [];
  state.quick = [];
  await act(async () => update());
}

const plan = () => state.texts.slice(0, 2);
const pill = (n: string) => state.quick.find((q) => (q.children as { props: { children: unknown } }).props.children === n)!;

beforeEach(() => {
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
  state.texts = [];
  state.form = null;
  state.params = { date: "2026-12-10" };
  state.post.mockClear();
  state.teams = async () => [];
  state.pills = [];
  state.fields = {};
  state.quick = [];
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.unstubAllGlobals();
});

describe("PaymentForm plan summary", () => {
  it("says how much each of 6 installments is and when the last one falls", async () => {
    await render();
    await change(() => state.fields.amount.onChangeText("6.000"));
    const six = pill("6");
    await change(() => six.onPress());
    expect(plan()).toEqual(["6 installments, ₺1,000.00 a month", "Last: May 2027"]);
  });

  it("names a single payment with no last month", async () => {
    await render();
    await change(() => state.fields.amount.onChangeText("750"));
    expect(state.texts[0]).toBe("Single payment, ₺750.00");
    expect(state.texts[1]).not.toMatch(/^Last:/);
  });

  it("waits for an amount before it shows one", async () => {
    await render();
    expect(state.texts[0]).toBe("Waiting for an amount");
  });

  it("gives a recurring reminder's end month", async () => {
    await render();
    await change(() => state.toggle!.onChange("recurring"));
    await change(() => state.endMonth!.onChange("2027-06"));
    expect(plan()).toEqual(["Day 10 of every month", "Ends: June 2027"]);
  });

  it("says a recurring reminder with no end month has no end", async () => {
    await render();
    await change(() => state.toggle!.onChange("recurring"));
    expect(plan()).toEqual(["Day 10 of every month", "No end"]);
  });
});

describe("PaymentForm monthly amount", () => {
  it("shows a recurring payment's monthly amount in the plan and saves it", async () => {
    await render();
    await change(() => state.toggle!.onChange("recurring"));
    await change(() => state.fields["Payment Name"].onChangeText("Dues"));
    expect(state.fields.amount.accessibilityLabel).toBe("Monthly amount (optional)");
    await change(() => state.fields.amount.onChangeText("1.000"));
    expect(plan()).toEqual(["Day 10 of every month, ₺1,000.00", "No end"]);
    await change(() => state.form!.onSubmit());
    expect(state.post).toHaveBeenCalledWith("/api/recurring", expect.objectContaining({ name: "Dues", amount: 1000 }));
  });
});

describe("PaymentForm bank", () => {
  it("saves the chosen bank", async () => {
    await render();
    await change(() => state.fields["Payment Name"].onChangeText("Card"));
    await change(() => state.fields.amount.onChangeText("750"));
    await change(() => state.fields["Bank (optional)"].onChangeText("garanti"));
    await change(() => state.form!.onSubmit());
    expect(state.post.mock.lastCall![1]).toMatchObject({ bank: "garanti" });
  });
});

describe("PaymentForm team", () => {
  it("saves to the team it was opened for, and as personal without one", async () => {
    const add = async () => {
      await render();
      await change(() => state.fields["Payment Name"].onChangeText("Laptop"));
      await change(() => state.fields.amount.onChangeText("750"));
      await change(() => state.form!.onSubmit());
      return (state.post.mock.lastCall![1] as { team_id: string | null }).team_id;
    };
    state.params = { date: "2026-12-10", team: "t-1", teamName: "Home" };
    state.teams = async () => [{ id: "t-1", name: "Home", members: [] }];
    expect(await add()).toBe("t-1");
    await act(async () => root?.unmount());
    state.params = { date: "2026-12-10" };
    expect(await add()).toBeNull();
  });
});

describe("PaymentForm in a team the user owns", () => {
  it("does not offer to add the payment for another member", async () => {
    state.params = { date: "2026-12-10", team: "t-1", teamName: "Home" };
    state.teams = async () => [
      { id: "t-1", name: "Home", members: [{ user_id: "u1", role: "owner" }, { user_id: "u2", role: "member", user: { name: "Ece" } }] },
    ];
    await render();
    expect(state.pills.flatMap((p) => p.options.map((o) => o.label))).not.toContain("Ece");
    expect(state.pills.at(-1)!.value).toBe("t-1");
  });
});

describe("PaymentForm team without a team list", () => {
  it("still shows the team it was opened for, so it can be changed to personal", async () => {
    state.params = { date: "2026-12-10", team: "t-1", teamName: "Home" };
    state.teams = async () => {
      throw new Error("offline");
    };
    await render();
    const team = state.pills.at(-1)!;
    expect([team.value, team.options.map((o) => o.label)]).toEqual(["t-1", ["Personal", "Home"]]);
    await change(() => team.onChange(""));
    expect(state.pills.at(-1)!.value).toBe("");
  });

  it("drops a team the user is no longer in", async () => {
    state.params = { date: "2026-12-10", team: "t-9", teamName: "Old" };
    state.teams = async () => [{ id: "t-1", name: "Home", members: [] }];
    await render();
    expect(state.pills.at(-1)!.value).toBe("");
  });
});

describe("PaymentForm missing-step submit", () => {
  it("keeps the button disabled and asking for the name while the name is empty", async () => {
    await render();
    await change(() => state.fields.amount.onChangeText("750"));
    expect(state.form).toMatchObject({ submitLabel: "Enter a payment name", disabled: true });
  });

  it("enables Add Payment once name, amount and count are valid", async () => {
    await render();
    await change(() => state.fields["Payment Name"].onChangeText("Laptop"));
    await change(() => state.fields.amount.onChangeText("750"));
    expect(state.form).toMatchObject({ submitLabel: "Add Payment", disabled: false });
  });
});

describe("PaymentForm quick-count pill", () => {
  it("names the amount box after the caption above it", async () => {
    await render();
    expect(state.fields.amount.accessibilityLabel).toBe("Total Amount");
  });

  it("sets the installment count from a quick-count pill", async () => {
    await render();
    expect(state.countInput?.value).toBe("1");
    const nine = pill("9");
    await change(() => nine.onPress());
    expect(state.countInput?.value).toBe("9");
    expect(pill("9").accessibilityState?.selected).toBe(true);
    expect(pill("1").accessibilityState?.selected).toBe(false);
  });
});
