import { describe, it, expect, vi } from "vitest";
import type { ReactElement } from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const inputs = vi.hoisted(() => ({ labels: [] as unknown[] }));

vi.mock("react-native", async () => {
  const { Fragment, createElement: h } = await import("react");
  const pass = ({ children }: { children?: unknown }) => h(Fragment, null, children as never);
  return {
    Pressable: pass,
    Text: () => null,
    TextInput: (props: { accessibilityLabel?: string }) => {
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

  it("tells the rows of a mixed-currency amount apart", () => {
    const lines = [{ currency: "TRY", amount: "10" }, { currency: "USD", amount: "5" }];
    const node = createElement(AmountLines, { label: "Amounts", lines, currencyOptions: [], onChange: ignore, addLabel: "Add" });
    expect(labels(node)).toEqual(["Amounts, TRY", "Amounts, USD"]);
  });
});
