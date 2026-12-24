import { describe, it, expect, vi } from "vitest";
import type { ReactElement } from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

type InputProps = { accessibilityLabel?: string; accessibilityHint?: string; className?: string };
const inputs = vi.hoisted(() => ({ labels: [] as unknown[], texts: [] as unknown[], last: null as unknown }));

vi.mock("react-native", async () => {
  const { Fragment, createElement: h } = await import("react");
  const pass = ({ children }: { children?: unknown }) => h(Fragment, null, children as never);
  return {
    Pressable: pass,
    Text: ({ children }: { children?: unknown }) => {
      inputs.texts.push(children);
      return null;
    },
    TextInput: (props: InputProps) => {
      inputs.last = props;
      inputs.labels.push(props.accessibilityLabel);
      return null;
    },
    View: pass,
  };
});
vi.mock("@ptracker/shared/i18n", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ptracker/shared/i18n")>();
  return { ...actual, useLang: () => ({ lang: "en", t: actual.translationsFor("en") }) };
});
vi.mock("@/components/ui/select-field", () => ({ SelectField: () => null }));
vi.mock("@/components/ui/icon", () => ({ Icon: () => null }));

import { AmountLines } from "@/components/ui/amount-lines";
import { TextField } from "@/components/ui/text-field";

const labels = (node: ReactElement) => {
  inputs.labels = [];
  renderToStaticMarkup(node);
  return inputs.labels;
};
const ignore = () => undefined;

describe("what a screen reader calls an amount box", () => {
  it("reads the label above a text field", () => {
    expect(labels(createElement(TextField, { label: "Amount", value: "", onChangeText: ignore }))).toEqual(["Amount"]);
  });

  it("takes a name of its own when the caption is drawn elsewhere", () => {
    expect(labels(createElement(TextField, { accessibilityLabel: "Total", value: "", onChangeText: ignore }))).toEqual(["Total"]);
  });

  it("tells the rows of a mixed-currency amount apart", () => {
    const lines = [{ currency: "TRY", amount: "10" }, { currency: "TRY", amount: "" }];
    const node = createElement(AmountLines, { label: "Amounts", lines, currencyOptions: [], onChange: ignore, addLabel: "Add" });
    expect(labels(node)).toEqual(["Amounts 1, TRY", "Amounts 2, TRY"]);
    expect(labels(createElement(AmountLines, { ...node.props, lines: [lines[0]] }))).toEqual(["Amounts, TRY"]);
  });
});

describe("a refused text field", () => {
  const shown = (error?: string) => {
    inputs.texts = [];
    renderToStaticMarkup(createElement(TextField, { label: "Amount", value: "", onChangeText: ignore, hint: "Updated today", error }));
    return inputs.last as InputProps;
  };

  it("shows the reason in place of the hint", () => {
    shown("Enter an amount");
    expect(inputs.texts).toEqual(["Amount", "Enter an amount"]);
    shown();
    expect(inputs.texts).toEqual(["Amount", "Updated today"]);
  });

  it("gets a red border and tells a screen reader why", () => {
    expect(shown("Enter an amount").className).toContain("border-red-700");
    expect(shown("Enter an amount").className).not.toContain("border-gray-400");
    expect(shown("Enter an amount").accessibilityHint).toBe("Enter an amount");
    expect(shown().className).toContain("border-gray-400");
    expect(shown().accessibilityHint).toBeUndefined();
  });
});
