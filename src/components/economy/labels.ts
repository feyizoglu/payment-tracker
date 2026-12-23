import type { Translations } from "@/lib/i18n";
import type { Currency } from "@/types";

export function currencyLabel(currency: Currency, t: Translations): string {
  const labels: Record<Currency, string> = {
    USD: t.currencyUSD,
    EUR: t.currencyEUR,
    GBP: t.currencyGBP,
    TRY: t.currencyTRY,
    BILEZIK: t.goldBilezik,
    GRAM_ALTIN: t.goldGram,
    CEYREK_ALTIN: t.goldCeyrek,
    YARIM_ALTIN: t.goldYarim,
    TAM_ALTIN: t.goldTam,
  };
  return labels[currency];
}
