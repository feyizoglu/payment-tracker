import { ActivityIndicator, Pressable, Text } from "react-native";

const TONES = {
  brand: "bg-brand",
  danger: "bg-[#B91C1C]",
  outline: "border border-gray-300 bg-surface",
};

// The main action of a screen or sheet. "danger" is the destructive variant, "outline" the way
// out beside one.
export function PrimaryButton({
  label,
  onPress,
  busy = false,
  disabled = false,
  tone = "brand",
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  tone?: keyof typeof TONES;
}) {
  const inactive = busy || disabled;
  const waiting = disabled && !busy;
  return (
    <Pressable
      accessibilityRole="button"
      className={`flex-row items-center justify-center gap-2 min-h-[52px] rounded-xl px-4 py-3 active:opacity-80 ${
        waiting ? "bg-gray-200" : TONES[tone]
      } ${busy ? "opacity-50" : ""}`}
      disabled={inactive}
      onPress={onPress}>
      {busy ? <ActivityIndicator color="#ffffff" /> : null}
      <Text className={`text-center text-base font-semibold ${
          waiting ? "text-gray-600" : tone === "outline" ? "text-gray-900" : "text-brand-fg"
        }`}>{label}</Text>
    </Pressable>
  );
}
