import { describe, it, expect, vi } from "vitest";
import type { ReactElement } from "react";
import type { PaidSummary as Summary } from "@ptracker/shared/month-view";

vi.mock("react-native", () => ({ Text: () => null, View: () => null }));
vi.mock("@ptracker/shared/i18n", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ptracker/shared/i18n")>();
  return { ...actual, useLang: () => ({ lang: "en", t: actual.translationsFor("en") }) };
});

import { Text } from "react-native";
import { PaidSummary } from "@/components/ui/paid-summary";

type Props = Record<string, unknown> & { children?: unknown };
type Node = ReactElement<Props>;

function nodes(node: unknown): Node[] {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const el = node as Node;
  return [el, ...nodes(el.props.children)];
}

const base: Summary = { currency: "TRY", left: 1250, paid: 0, due: 1250, ratio: 0, otherLeft: {}, otherPaid: {}, otherDue: {}, missing: 0 };
const texts = (summary: Summary) =>
  nodes(PaidSummary({ label: "Left", summary }) as Node)
    .filter((n) => n.type === Text)
    .map((n) => n.props.children);

describe("PaidSummary other currencies", () => {
  it("adds what is left in other currencies next to the headline", () => {
    const shown = texts({ ...base, otherLeft: { USD: 9.99 } });
    expect(shown[1]).toBe("₺1,250.00");
    expect(shown[2]).toEqual(["+ ", "$9.99"]);
  });

  it("counts what was paid and due in other currencies", () => {
    const shown = texts({ ...base, paid: 100, otherPaid: { USD: 500 }, otherDue: { USD: 500 } });
    expect(shown).toContain("₺100.00 + $500.00 paid");
    expect(shown).toContain("Total ₺1,250.00 + $500.00");
  });

  it("appends nothing when every amount is in the headline currency", () => {
    const shown = texts(base);
    expect(shown[1]).toBe("₺1,250.00");
    expect(shown).not.toContainEqual(expect.arrayContaining(["+ "]));
    expect(shown).toHaveLength(4);
  });
});

describe("PaidSummary missing amounts", () => {
  const missing = "2 payments have no amount yet and are not in the total";

  it("counts the payments with no amount", () => {
    expect(texts({ ...base, missing: 2 })).toContain(missing);
  });

  it("speaks of a single payment in the singular", () => {
    expect(texts({ ...base, missing: 1 })).toContain("1 payment has no amount yet and is not in the total");
  });

  it("says nothing when every payment has one", () => {
    expect(texts(base)).not.toContain("0 payments have no amount yet and are not in the total");
  });
});
