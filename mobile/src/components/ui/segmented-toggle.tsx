import { Pressable, Text, View } from "react-native";

import { Field } from "@/components/ui/field";
import type { SelectOption } from "@/components/ui/select-field";

// Two-or-three-way inline choice (payment type, amount entry mode). Same role as the
// web form's segmented buttons; for longer option lists use SelectField instead.
export function SegmentedToggle({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label?: string;
  value: string;
  options: SelectOption[];
  onChange: (next: string) => void;
  hint?: string;
}) {
  const row = (
    <View className="flex-row rounded-xl bg-gray-200 p-[3px]">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={option.disabled ? { disabled: true, selected: active } : { selected: active }}
            disabled={option.disabled}
            className={`min-h-11 flex-1 items-center justify-center rounded-[10px] px-2 py-1.5 ${active ? "bg-surface" : ""} ${option.disabled ? "opacity-40" : ""}`}
            onPress={() => onChange(option.value)}>
            <Text
              className={`text-center text-[15px] font-semibold ${active ? "text-gray-900" : "text-gray-600"}`}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  if (!label) return row;
  return (
    <Field label={label} hint={hint}>
      {row}
    </Field>
  );
}
