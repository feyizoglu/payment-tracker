import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { confirmsDelete, deletedUserLabel } from "./delete-account";
import { translationsFor } from "./i18n";

describe("confirmsDelete", () => {
  it.each(["SİL", "SIL", "sil", "Sil", "sıl", " sil "])("takes %j for SİL", (typed) => {
    expect(confirmsDelete(typed, "SİL")).toBe(true);
  });

  it.each(["DELETE", "delete", "Delete "])("takes %j for DELETE", (typed) => {
    expect(confirmsDelete(typed, "DELETE")).toBe(true);
  });

  it.each(["", " ", "Sİ", "silme", "DELETE"])("does not take %j for SİL", (typed) => {
    expect(confirmsDelete(typed, "SİL")).toBe(false);
  });
});

describe("deletedUserLabel", () => {
  it.each(["en", "tr"] as const)("is the name the %s dialog promises", (lang) => {
    expect(translationsFor(lang).deleteAccountShared).toContain(`“${deletedUserLabel(lang)}”`);
  });

  it.each([["en", "are deleted if nobody else"], ["tr", "hesabı olan başka kimse yoksa silinir"]] as const)("%s says what happens when nobody is left", (lang, text) => {
    expect(translationsFor(lang).deleteAccountShared).toContain(text);
  });

  it("imports nothing, so the server route can call it", () => {
    expect(readFileSync("shared/delete-account.ts", "utf8")).not.toMatch(/^import /m);
  });
});
