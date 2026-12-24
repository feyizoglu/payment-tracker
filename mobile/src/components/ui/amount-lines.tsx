import { useLang } from "@ptracker/shared/i18n";
import { getCurrencySymbol } from "@ptracker/shared/payments";
import { Pressable, Text, TextInput, View } from "react-native";

import { Field, inputBoxClass } from "@/components/ui/field";
import { SelectField, type SelectOption } from "@/components/ui/select-field";
import { Icon } from "@/components/ui/icon";
import type { AmountLine } from "@/lib/occurrence-edit";

// Repeatable "currency + amount" rows for a per-occurrence amount override. One row is
// the common case; extra rows let a single occurrence be paid partly in another
// currency, which is what the API's `amounts` array models.
export function AmountLines({
  label,
  lines,
  currencyOptions,
  onChange,
  addLabel,
}: {
  label: string;
  lines: AmountLine[];
  currencyOptions: SelectOption[];
  onChange: (next: AmountLine[]) => void;
  addLabel: string;
}) {
  const { t } = useLang();

  function update(index: number, patch: Partial<AmountLine>) {
    onChange(lines.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  }

  return (
    <Field label={label}>
      <View className="gap-2">
        {lines.map((line, index) => (
          <View key={index} className="flex-row items-end gap-2">
            <View className="w-32">
              <SelectField
                value={line.currency}
                options={currencyOptions}
                onChange={(currency) => update(index, { currency })}
              />
            </View>
            <TextInput
              className={`${inputBoxClass} flex-1 text-base`}
              accessibilityLabel={`${lines.length > 1 ? `${label} ${index + 1}` : label}, ${line.currency}`}
              value={line.amount}
              onChangeText={(amount) => update(index, { amount })}
              placeholder={`${getCurrencySymbol(line.currency)} 0.00`}
              placeholderTextColor="#6b7280"
              keyboardType="decimal-pad"
            />
            {lines.length > 1 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.delete}
                className="h-12 w-11 items-center justify-center"
                onPress={() => onChange(lines.filter((_, i) => i !== index))}>
                <Icon name="close" size={18} />
              </Pressable>
            ) : null}
          </View>
        ))}

        <Pressable accessibilityRole="button" className="min-h-11 justify-center self-start" onPress={() => onChange([...lines, { currency: "TRY", amount: "" }])}>
          <Text className="text-sm font-semibold text-blue-700">+ {addLabel}</Text>
        </Pressable>
      </View>
    </Field>
  );
}
