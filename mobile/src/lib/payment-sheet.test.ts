import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRequire } from "node:module";
import { act, createElement } from "react";
import type { Occurrence, Payment } from "@ptracker/shared/types";

type Press = { label: string; onPress: () => void; disabled?: boolean };

const state = vi.hoisted(() => ({
  os: "android",
  texts: [] as string[],
  presses: [] as Press[],
  amount: null as null | { value: string; onChangeText: (v: string) => void },
  date: null as null | { value: string; onChange: (v: string) => void },
  scope: null as null | { label?: string; onChange: (v: string) => void },
  dismissed: () => undefined as void,
  locked: false,
  api: {
    put: async (_url: string, _body: unknown) => undefined as unknown,
    del: async (_url: string) => undefined as unknown,
  },
}));

vi.mock("react-native", async () => {
  const { Fragment, createElement: h } = await import("react");
  const pass = ({ children }: { children?: unknown }) => h(Fragment, null, children as never);
  const label = (node: unknown): string => {
    if (Array.isArray(node)) return node.map(label).join("|");
    if (typeof node === "string") return node;
    if (!node || typeof node !== "object" || !("props" in node)) return "";
    return label((node as { props: { children?: unknown } }).props.children);
  };
  return {
    Platform: { get OS() { return state.os; } },
    Pressable: ({ children, onPress }: { children?: unknown; onPress: () => void }) => {
      state.presses.push({ label: label(children), onPress });
      return null;
    },
    Text: ({ children }: { children?: unknown }) => {
      state.texts.push(label(children));
      return null;
    },
    View: pass,
  };
});
vi.mock("@ptracker/shared/i18n", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ptracker/shared/i18n")>();
  return { ...actual, useLang: () => ({ lang: "en", t: actual.translationsFor("en") }) };
});
vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({ api: state.api }) }));
vi.mock("@/components/ui/bottom-sheet", async () => {
  const { Fragment, createElement: h } = await import("react");
  return {
    BottomSheet: ({ children, visible, locked, onDismissed }: { children?: unknown; visible: boolean; locked: boolean; onDismissed: () => void }) => {
      state.dismissed = onDismissed;
      state.locked = locked;
      return visible ? h(Fragment, null, children as never) : null;
    },
  };
});
vi.mock("@/components/ui/icon-button", () => ({
  IconButton: (props: Press) => {
    state.presses.push(props);
    return null;
  },
}));
vi.mock("@/components/ui/paid-summary", () => ({ ProgressBar: () => null }));
vi.mock("@/components/ui/error-banner", () => ({
  ErrorBanner: ({ message }: { message: string }) => {
    state.texts.push(message);
    return null;
  },
}));
vi.mock("@/components/ui/primary-button", () => ({
  PrimaryButton: (props: Press) => {
    state.presses.push(props);
    return null;
  },
}));
vi.mock("@/components/ui/text-field", () => ({
  TextField: (props: NonNullable<typeof state.amount>) => {
    state.amount = props;
    return null;
  },
}));
vi.mock("@/components/ui/date-field", () => ({
  DateField: (props: NonNullable<typeof state.date>) => {
    state.date = props;
    return null;
  },
}));
vi.mock("@/components/ui/radio-group", () => ({
  RadioGroup: (props: NonNullable<typeof state.scope>) => {
    state.scope = props;
    return null;
  },
}));

const openBank = vi.hoisted(() => vi.fn<(bank: { id: string }) => Promise<void>>());
vi.mock("@/lib/open-bank", () => ({ openBank }));

import { PaymentSheet, type SheetTarget } from "@/components/payment-sheet";

interface Root {
  render(node: unknown): void;
  unmount(): void;
}
const { createRoot } = createRequire(import.meta.url)("react-dom/client") as { createRoot: (c: unknown) => Root };
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
const calls = {
  onClose: vi.fn(),
  onTogglePaid: vi.fn(),
  onChanged: vi.fn(),
  onEditSeries: vi.fn(),
  onMoreOptions: vi.fn(),
};

function container() {
  const noop = { addEventListener: () => undefined, removeEventListener: () => undefined };
  return { nodeType: 1, nodeName: "DIV", tagName: "DIV", ownerDocument: { nodeType: 9, ...noop }, ...noop };
}

const loan: Payment = {
  id: "p-1", team_id: null, user_id: "u1", name: "Loan", amount: 1200, currency: "TRY",
  start_date: "2026-01-15", day_of_month: 15, total_installments: 12, paid_installments: 2, created_at: "",
};
const installment: Occurrence = {
  kind: "installment", sourceId: "p-1", name: "Loan", currency: "TRY", user_id: "u1", team_id: null,
  dueDate: new Date(2026, 2, 15), amount: 100, isPaid: false, installmentIndex: 2, totalInstallments: 12,
};
const bill: Occurrence = {
  kind: "recurring", sourceId: "r-1", name: "Power", currency: "TRY", user_id: "u1", team_id: null,
  dueDate: new Date(2026, 2, 24), amount: null, isPaid: false, period: "2026-03-01",
};

async function show(target: SheetTarget | null, toggling = false, canManage = true, next: { go: () => void } | null = null) {
  state.texts = [];
  state.presses = [];
  state.amount = null;
  state.scope = null;
  root ??= createRoot(container());
  await act(async () => root?.render(createElement(PaymentSheet, { target, subtitle: "Personal, You", toggling, canManage, next, ...calls })));
}

async function press(label: string) {
  const found = state.presses.findLast((p) => p.label.split("|")[0] === label);
  if (!found) throw new Error(`no button "${label}" among ${state.presses.map((p) => p.label).join(", ")}`);
  state.texts = [];
  state.presses = [];
  await act(async () => found.onPress());
}

beforeEach(() => {
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
  vi.clearAllMocks();
  state.os = "android";
  state.api = { put: vi.fn(async () => undefined), del: vi.fn(async () => undefined) };
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.unstubAllGlobals();
});

describe("PaymentSheet", () => {
  it("shows the amount, the place in the plan and what is left of it", async () => {
    await show({ occurrence: installment, lines: [installment], payment: loan });
    expect(state.texts).toContain("₺100.00");
    expect(state.texts).toContain("Installment 3 of 12");
    expect(state.texts).toContain("10 left, ₺1,000.00");
    expect(state.texts).toContain("15 March 2026, Personal, You");
  });

  it("keeps what was typed when the paid state changes, and starts over when it is opened again", async () => {
    const target = (isPaid: boolean) => ({ occurrence: { ...installment, isPaid }, lines: [{ ...installment, isPaid }], payment: loan });
    await show(target(true));
    await press("Edit this installment");
    await act(async () => state.amount!.onChangeText("90"));
    await show(target(false));
    expect(state.amount!.value).toBe("90");
    await show(null);
    await show(target(false));
    expect(state.amount).toBeNull();
    await press("Mark as paid");
    expect(calls.onTogglePaid).toHaveBeenCalledWith(target(false).occurrence);
  });

  it("opens the payment's bank and stays, so it can be marked as paid afterwards", async () => {
    openBank.mockResolvedValue(undefined);
    await show({ occurrence: { ...installment, bank: "garanti" }, lines: [installment], payment: loan });
    await press("Open the Garanti BBVA app");
    expect(openBank.mock.lastCall![0].id).toBe("garanti");
    expect(calls.onClose).not.toHaveBeenCalled();
  });

  it("offers the bank of a bill that has no amount yet, and says when it did not open", async () => {
    openBank.mockRejectedValue(new Error("no app"));
    await show({ occurrence: { ...bill, bank: "teb" }, lines: [bill] });
    await press("Open the TEB app");
    expect(state.texts).toContain("Could not open the bank's app");
  });

  it("has no bank button without a bank it knows", async () => {
    await show({ occurrence: { ...installment, bank: "gone" }, lines: [installment], payment: loan });
    expect(state.presses.some((p) => p.label.startsWith("Open the"))).toBe(false);
  });

  it("asks about the later months for a new monthly amount, and sends it from this month on", async () => {
    const dues = { ...bill, amount: 1000, seriesAmount: { currency: "TRY", amount: 1000 }, amountFromSeries: true };
    await show({ occurrence: dues, lines: [dues] });
    await press("Edit this month");
    expect(state.scope).toBeNull();
    await act(async () => state.amount!.onChangeText("1200"));
    expect(state.scope!.label).toBe("Apply the change to");
    await act(async () => state.scope!.onChange("forward"));
    await press("Save");
    expect(state.api.put).toHaveBeenCalledWith("/api/recurring/r-1/day-forward", { period: "2026-03-01", amount: 1200, amount_currency: "TRY" });
  });

  it("keeps the exact amount when only the date is changed", async () => {
    const third = { ...installment, amount: 12.345 };
    const override = { id: "o-1", payment_id: "p-1", installment_index: 2, due_date: null, amount: 12.345, created_at: "" };
    await show({ occurrence: third, lines: [third], payment: { ...loan, overrides: [override] } });
    await press("Edit this installment");
    await act(async () => state.date!.onChange("2026-04-02"));
    await press("Save");
    expect(state.api.put).toHaveBeenCalledWith(
      "/api/payments/p-1/override",
      expect.objectContaining({ due_date: "2026-04-02", amounts: [{ currency: "TRY", amount: 12.345 }] })
    );
  });

  it("leaves the share to the plan when only the date is changed", async () => {
    const uneven = { ...installment, amount: 1000 / 3 };
    await show({ occurrence: uneven, lines: [uneven], payment: { ...loan, amount: 1000, total_installments: 3 } });
    await press("Edit this installment");
    await act(async () => state.date!.onChange("2026-04-02"));
    await press("Save");
    expect(state.api.put).toHaveBeenCalledWith(
      "/api/payments/p-1/override",
      { installment_index: 2, due_date: "2026-04-02", amounts: [] }
    );
  });

  it("does not store the date when only the amount is changed", async () => {
    await show({ occurrence: installment, lines: [installment], payment: loan });
    await press("Edit this installment");
    await act(async () => state.amount!.onChangeText("90"));
    await press("Save");
    expect(state.api.put).toHaveBeenCalledWith("/api/payments/p-1/override", {
      installment_index: 2,
      due_date: null,
      amounts: [{ currency: "TRY", amount: 90 }],
    });
  });

  it("takes what was typed to the full form", async () => {
    await show({ occurrence: installment, lines: [installment], payment: loan });
    await press("Edit this installment");
    await act(async () => state.date!.onChange("2026-04-02"));
    await press("Add another currency or reset");
    expect(calls.onMoreOptions).toHaveBeenLastCalledWith(installment, { date: "2026-04-02", scope: "one" });
    await show({ occurrence: bill, lines: [bill] });
    await act(async () => state.amount!.onChangeText("500"));
    await press("Add another currency or reset");
    expect(calls.onMoreOptions).toHaveBeenLastCalledWith(bill, expect.objectContaining({ amount: "500" }));
  });

  it("closes and marks the payment paid", async () => {
    await show({ occurrence: installment, lines: [installment], payment: loan });
    await press("Mark as paid");
    expect(calls.onClose).toHaveBeenCalledTimes(1);
    expect(calls.onTogglePaid).toHaveBeenCalledWith(installment);
  });

  it("cannot mark a payment while another tick is still being saved", async () => {
    const markButton = () => state.presses.findLast((p) => p.label === "Mark as paid");
    await show({ occurrence: installment, lines: [installment], payment: loan }, true);
    expect(markButton()?.disabled).toBe(true);
    await show({ occurrence: installment, lines: [installment], payment: loan });
    expect(markButton()?.disabled).toBe(false);
  });

  it("saves a new amount and date for this installment only", async () => {
    await show({ occurrence: installment, lines: [installment], payment: loan });
    await press("Edit this installment");
    await act(async () => state.amount!.onChangeText("1.250,50"));
    await act(async () => state.date!.onChange("2026-04-02"));
    await press("Save");
    expect(state.api.put).toHaveBeenCalledWith("/api/payments/p-1/override", {
      installment_index: 2,
      due_date: "2026-04-02",
      amounts: [{ currency: "TRY", amount: 1250.5 }],
    });
    expect(calls.onChanged).toHaveBeenCalledTimes(1);
  });

  it("can move the day of the following installments too", async () => {
    await show({ occurrence: installment, lines: [installment], payment: loan });
    await press("Edit this installment");
    expect(state.scope).toBeNull();
    await act(async () => state.date!.onChange("2026-03-20"));
    await act(async () => state.scope!.onChange("forward"));
    await press("Save");
    expect(state.api.put).toHaveBeenCalledWith("/api/payments/p-1/day-forward", expect.objectContaining({ day: 20 }));
  });

  it("opens on the amount when the month has none yet, and refuses an empty one", async () => {
    await show({ occurrence: bill, lines: [bill] });
    expect(state.amount?.value).toBe("");
    await press("Save");
    expect(state.api.put).not.toHaveBeenCalled();
    expect(state.texts).toContain("Amount must be greater than 0");
  });

  it("moves a month without an amount to another day", async () => {
    await show({ occurrence: bill, lines: [bill] });
    await act(async () => state.date!.onChange("2026-03-28"));
    await press("Save");
    expect(state.api.put).toHaveBeenCalledWith("/api/recurring/r-1/entry", { period: "2026-03-01", due_date: "2026-03-28" });
  });

  it("marks a month without an amount paid", async () => {
    await show({ occurrence: bill, lines: [bill] });
    await press("Mark as paid");
    expect(calls.onTogglePaid).toHaveBeenCalledWith(bill);
    expect(calls.onClose).toHaveBeenCalledTimes(1);
  });

  it("does not mark a month paid over an amount that is not saved yet", async () => {
    await show({ occurrence: bill, lines: [bill] });
    state.presses = [];
    await act(async () => state.amount!.onChangeText("1.250"));
    expect(state.presses.findLast((p) => p.label === "Mark as paid")?.disabled).toBe(true);
  });

  it("only shows someone else's payment", async () => {
    await show({ occurrence: installment, lines: [installment], payment: loan }, false, false);
    expect(state.texts).toContain("Installment 3 of 12");
    expect(state.presses.map((p) => p.label)).toEqual(["Close"]);
    await act(async () => root?.unmount());
    root = null;
    await show({ occurrence: bill, lines: [bill] }, false, false);
    expect(state.amount).toBeNull();
    expect(state.presses.map((p) => p.label)).toEqual(["Close"]);
  });

  it("sends a payment in several currencies to the full form", async () => {
    const dollars = { ...installment, currency: "USD", amount: 5 };
    await show({ occurrence: installment, lines: [installment, dollars], payment: loan });
    expect(state.texts).toContain("₺100.00 + $5.00");
    await press("Edit this installment");
    expect(calls.onMoreOptions).toHaveBeenCalledWith(installment);
    expect(state.amount).toBeNull();
  });

  it("deletes the series only after it is confirmed", async () => {
    await show({ occurrence: bill, lines: [bill] });
    await press("Delete series");
    expect(state.api.del).not.toHaveBeenCalled();
    await press("Delete series");
    expect(state.api.del).toHaveBeenCalledWith("/api/recurring/r-1");
    expect(calls.onChanged).toHaveBeenCalledTimes(1);
  });

  it("stays open with the reason when a save fails", async () => {
    state.api.del = vi.fn(async () => {
      throw new Error("Forbidden");
    });
    await show({ occurrence: installment, lines: [installment], payment: loan });
    await press("Delete series");
    await press("Delete series");
    expect(state.texts).toContain("Forbidden");
    expect(calls.onClose).not.toHaveBeenCalled();
    expect(calls.onChanged).not.toHaveBeenCalled();
  });

  it("cannot be left while a save is running, and can again once it has failed", async () => {
    let fail: (e: Error) => void = () => undefined;
    state.api.put = vi.fn(() => new Promise((_, reject) => (fail = reject)));
    await show({ occurrence: installment, lines: [installment], payment: loan });
    await press("Edit this installment");
    await press("Save");
    expect(state.locked).toBe(true);
    await press("Add another currency or reset");
    expect(calls.onMoreOptions).not.toHaveBeenCalled();
    expect(calls.onClose).not.toHaveBeenCalled();
    await act(async () => fail(new Error("offline")));
    expect(state.locked).toBe(false);
    expect(state.texts).toContain("offline");
  });

  it("keeps the close button from closing while a save is running, and lets it close once the save has failed", async () => {
    let fail: (e: Error) => void = () => undefined;
    state.api.put = vi.fn(() => new Promise((_, reject) => (fail = reject)));
    await show({ occurrence: installment, lines: [installment], payment: loan });
    await press("Edit this installment");
    await press("Save");
    await press("Close");
    expect(calls.onClose).not.toHaveBeenCalled();
    await act(async () => fail(new Error("offline")));
    await press("Close");
    expect(calls.onClose).toHaveBeenCalledTimes(1);
  });

  it("opens the next payment unlocked after a save has succeeded", async () => {
    await show({ occurrence: installment, lines: [installment], payment: loan });
    await press("Edit this installment");
    await press("Save");
    expect(calls.onChanged).toHaveBeenCalledTimes(1);
    await show({ occurrence: { ...installment, installmentIndex: 3 }, lines: [installment], payment: loan });
    expect(state.locked).toBe(false);
    await press("Edit the whole series");
    expect(calls.onEditSeries).toHaveBeenCalledTimes(1);
  });

  it("starts over when the same payment is opened again", async () => {
    await show({ occurrence: installment, lines: [installment], payment: loan });
    await press("Delete series");
    await show(null);
    await show({ occurrence: installment, lines: [installment], payment: loan });
    expect(state.presses.map((p) => p.label)).toContain("Mark as paid");
  });

  describe("when a tapped reminder needs another screen", () => {
    const open: SheetTarget = { occurrence: installment, lines: [installment], payment: loan };

    it("opens it at once when no payment is open", async () => {
      for (const os of ["android", "ios"]) {
        state.os = os;
        const next = { go: vi.fn() };
        await show(null, false, true, next);
        await show(null, false, true, next);
        expect(next.go).toHaveBeenCalledTimes(1);
      }
    });

    it("closes the open payment first, and on iOS waits until it has left", async () => {
      const next = { go: vi.fn() };
      await show(open);
      await show(open, false, true, next);
      expect(calls.onClose).toHaveBeenCalledTimes(1);
      expect(next.go).toHaveBeenCalledTimes(1);

      state.os = "ios";
      const later = { go: vi.fn() };
      await show(open, false, true, later);
      expect(calls.onClose).toHaveBeenCalledTimes(2);
      await show(null, false, true, later);
      expect(later.go).not.toHaveBeenCalled();
      state.dismissed();
      expect(later.go).toHaveBeenCalledTimes(1);
    });

    it("also waits on iOS for a payment that is just closing", async () => {
      state.os = "ios";
      const next = { go: vi.fn() };
      await show(open);
      await show(null);
      await show(null, false, true, next);
      expect(next.go).not.toHaveBeenCalled();
      state.dismissed();
      expect(next.go).toHaveBeenCalledTimes(1);
    });

    it("opens it at once on iOS when the last payment has already left", async () => {
      state.os = "ios";
      const next = { go: vi.fn() };
      await show(open);
      await show(null);
      state.dismissed();
      await show(null, false, true, next);
      expect(next.go).toHaveBeenCalledTimes(1);
    });

    it("waits for a running save, and opens once it has closed the sheet", async () => {
      let finish: () => void = () => undefined;
      state.api.put = vi.fn(() => new Promise<undefined>((resolve) => (finish = () => resolve(undefined))));
      const next = { go: vi.fn() };
      await show(open);
      await press("Edit this installment");
      await press("Save");
      await show(open, false, true, next);
      expect(next.go).not.toHaveBeenCalled();
      calls.onClose.mockImplementationOnce(() => void root?.render(createElement(PaymentSheet, { target: null, subtitle: "", toggling: false, canManage: true, next, ...calls })));
      await act(async () => finish());
      expect(next.go).toHaveBeenCalledTimes(1);
    });

    it("keeps the reason of a failed save in view, and opens once the person has closed it", async () => {
      let fail: (e: Error) => void = () => undefined;
      state.api.put = vi.fn(() => new Promise((_, reject) => (fail = reject)));
      const next = { go: vi.fn() };
      await show(open);
      await press("Edit this installment");
      await press("Save");
      await show(open, false, true, next);
      await act(async () => fail(new Error("offline")));
      expect(state.texts).toContain("offline");
      await show(open, false, true, next);
      expect(calls.onClose).not.toHaveBeenCalled();
      expect(next.go).not.toHaveBeenCalled();
      await show(null, false, true, next);
      expect(next.go).toHaveBeenCalledTimes(1);
    });
  });

  it("opens the series at once on Android, and on iOS after the sheet has left", async () => {
    await show({ occurrence: installment, lines: [installment], payment: loan });
    await press("Edit the whole series");
    expect(calls.onEditSeries).toHaveBeenCalledTimes(1);

    state.os = "ios";
    calls.onEditSeries.mockClear();
    await show({ occurrence: installment, lines: [installment], payment: loan });
    await press("Edit the whole series");
    expect(calls.onEditSeries).not.toHaveBeenCalled();
    state.dismissed();
    expect(calls.onEditSeries).toHaveBeenCalledWith(installment);
  });
});
