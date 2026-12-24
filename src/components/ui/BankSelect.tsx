import { input, label } from "@/components/ui/styles";
import { bankOptions } from "@/lib/banks";
import { useLang } from "@/lib/i18n";

export default function BankSelect({ value, onChange }: { value: string; onChange: (bank: string) => void }) {
  const { t } = useLang();
  return (
    <label className={label}>
      {t.bankOptional}
      <select name="bank" value={value} onChange={(e) => onChange(e.target.value)} className={input}>
        {bankOptions(t.noBank).map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
