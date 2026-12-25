import { expect, it, vi } from "vitest";
import { sameJson } from "./same-json";

it("matches the list that was read, or that there was none", () => {
  const query = { eq: vi.fn(() => "eq"), is: vi.fn(() => "is") };
  expect(sameJson(query, "amounts", [{ currency: "TRY", amount: 5 }])).toBe("eq");
  expect(query.eq).toHaveBeenCalledWith("amounts", '[{"currency":"TRY","amount":5}]');
  sameJson(query, "amounts", []);
  expect(query.eq).toHaveBeenLastCalledWith("amounts", "[]");
  expect(sameJson(query, "amounts", undefined)).toBe("is");
  expect(query.is).toHaveBeenCalledWith("amounts", null);
});
