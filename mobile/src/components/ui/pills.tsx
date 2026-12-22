import { Pressable, ScrollView, Text, View } from "react-native";

import type { SelectOption } from "@/components/ui/select-field";

const ACTIVE = { brand: "border-brand bg-brand", green: "border-[#15803D] bg-[#15803D]" };

// Single choice shown as round buttons. `fill` stretches them over the row; otherwise the row
// scrolls sideways, because team names have no length limit.
export function Pills({
  value,
  options,
  onChange,
  tone = "brand",
  fill = false,
}: {
  value: string | null;
  options: SelectOption[];
  onChange: (next: string) => void;
  tone?: keyof typeof ACTIVE;
  fill?: boolean;
}) {
  const buttons = options.map((option) => {
    const active = option.value === value;
    return (
      <Pressable
        key={option.value}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        onPress={() => onChange(option.value)}
        className={`h-11 items-center justify-center rounded-full border px-4 ${fill ? "flex-1" : ""} ${
          active ? ACTIVE[tone] : "border-gray-300 bg-surface"
        }`}>
        <Text className={`text-sm font-medium ${active ? "text-white" : "text-gray-700"}`} numberOfLines={1}>
          {option.label}
        </Text>
      </Pressable>
    );
  });

  if (fill) return <View className="flex-row gap-2">{buttons}</View>;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerClassName="gap-2">
      {buttons}
    </ScrollView>
  );
}
