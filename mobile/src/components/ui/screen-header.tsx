import type { ReactNode } from "react";
import { Text, View } from "react-native";

import { IconButton } from "@/components/ui/icon-button";

export function ScreenHeader({
  title,
  onBack,
  backLabel = "",
  children,
}: {
  title: string;
  onBack?: () => void;
  backLabel?: string;
  children?: ReactNode; // actions on the right
}) {
  return (
    <View className={`h-[52px] flex-row items-center gap-1 border-b border-gray-200 bg-surface pr-2 ${onBack ? "pl-2" : "pl-4"}`}>
      {onBack ? <IconButton icon="back" label={backLabel} onPress={onBack} /> : null}
      <Text className="flex-1 text-lg font-semibold text-gray-900" numberOfLines={1}>
        {title}
      </Text>
      {children}
    </View>
  );
}
