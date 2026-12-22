import { ReactNode } from "react";
import { Text, View } from "react-native";

// Label + control + optional hint. Every form control in ui/ wraps its input in this
// so labels, spacing, and hint styling stay identical across screens.
export function Field({
  label,
  hint,
  children,
}: {
  label?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <View className="gap-1.5">
      {label ? <Text className="text-sm font-medium text-gray-700">{label}</Text> : null}
      {children}
      {hint ? <Text className="text-[13px] text-gray-600">{hint}</Text> : null}
    </View>
  );
}

// Shared border/padding for anything that looks like an input box (TextInput, and the
// Pressables that open the select and date pickers). A TextInput adds its own text size.
export const inputBoxClass =
  "min-h-12 rounded-xl border border-gray-400 bg-surface px-3.5 text-gray-900";
