import { input } from "@/components/ui/styles";
import { ALLOWED_CURRENCIES, getCurrencySymbol } from "@/lib/payments";

export default function CurrencySelect({ name, value, onChange }: { name: string; value: string; onChange: (currency: string) => void }) {
  return (
    <select aria-label={name} value={value} onChange={(e) => onChange(e.target.value)} className={input}>
      {ALLOWED_CURRENCIES.map((c) => (
        <option key={c} value={c}>
          {getCurrencySymbol(c)} {c}
        </option>
      ))}
    </select>
  );
}
