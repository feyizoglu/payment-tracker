import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PrivacyPage from "./page";

describe("PrivacyPage", () => {
  const html = renderToStaticMarkup(createElement(PrivacyPage));

  it("shows the policy in English and Turkish", () => {
    expect(html).toContain('id="en" lang="en"');
    expect(html).toContain("Privacy Policy</h1>");
    expect(html).toContain('id="tr" lang="tr"');
    expect(html).toContain("Gizlilik Politikası</h1>");
  });

  it.each([
    ["Reminder notifications contain", "Hatırlatma bildirimleri"],
    ["not end-to-end encryption", "uçtan uca şifreleme değildir"],
    ["numbers of instalments, whether something is paid", "taksit sayıları, ödenip ödenmediği"],
    ["home-screen widget", "ana ekran widget"],
    ["“Delete my account”", "“Hesabımı sil”"],
    ["passes to someone who is still in it", "orada kalan bir kişiye geçer"],
    ["the payment, word and asset reminders", "ödeme, kelime ve varlık hatırlatmalarını"],
  ])("says the same in both languages: %s", (en, tr) => {
    expect(html).toContain(en);
    expect(html).toContain(tr);
  });

  it("gives a contact address in each language", () => {
    expect(html.match(/href="mailto:[^"]+@[^"]+"/g)).toHaveLength(2);
  });
});
