import { Pressable } from "react-native";

import { Icon, type IconName } from "@/components/ui/icon";

const FILLED = { brand: "bg-brand", green: "bg-[#15803D]" };

// A 44 px touch target. `filled` is the coloured square the screen headers use for "add".
export function IconButton({
  icon,
  label,
  onPress,
  filled,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  filled?: keyof typeof FILLED;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className={`h-11 w-11 items-center justify-center rounded-xl active:opacity-60 ${filled ? FILLED[filled] : ""}`}>
      <Icon name={icon} size={filled ? 24 : 22} tone={filled ? "onColor" : "muted"} />
    </Pressable>
  );
}
