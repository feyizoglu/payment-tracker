import { Pressable, Text, View } from "react-native";

import { Field } from "@/components/ui/field";
import type { SelectOption } from "@/components/ui/select-field";

// Stacked single-choice list. Used for the day-change scope question, where both
// options are long sentences and a segmented control would truncate them.
export function RadioGroup({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (next: string) => void;
}) {
  return (
    <Field label={label}>
      <View className="gap-1">
        {options.map((option) => {
          const active = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              className="min-h-11 flex-row items-center gap-3"
              onPress={() => onChange(option.value)}>
              <View className={`h-5 w-5 items-center justify-center rounded-full border-2 ${active ? "border-blue-600" : "border-gray-500"}`}>
                {active ? <View className="h-2.5 w-2.5 rounded-full bg-blue-600" /> : null}
              </View>
              <Text className={`flex-1 text-[15px] ${active ? "text-gray-900" : "text-gray-700"}`}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Field>
  );
}
