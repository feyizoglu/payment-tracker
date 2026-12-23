import { Pressable, Text, View } from "react-native";

import { Field } from "@/components/ui/field";
import type { SelectOption } from "@/components/ui/select-field";

// One rule picked from a few options, on the dark game screens. The options wrap, so a long
// list needs no sheet.
export function GameChoice({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (next: string) => void;
  hint?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      <View className="flex-row flex-wrap gap-2">
        {options.map((option) => {
          const active = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={option.disabled ? { disabled: true, selected: active } : { selected: active }}
              disabled={option.disabled}
              onPress={() => onChange(option.value)}
              className={`min-h-11 grow items-center justify-center rounded-xl border px-3 active:opacity-70 ${
                active ? "border-white bg-white" : "border-[#6B7280]"
              } ${option.disabled ? "opacity-40" : ""}`}>
              <Text className={`text-center text-[15px] font-semibold ${active ? "text-[#111827]" : "text-gray-700"}`}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </Field>
  );
}
