import { Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BottomTabInset } from "@/constants/theme";

// Sits above the tab bar: on Android the tab screen already ends there, on iOS it runs under it.
export function UndoToast({ text, undoLabel, onUndo }: { text: string; undoLabel: string; onUndo: () => void }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ bottom: 12 + (Platform.OS === "ios" ? BottomTabInset + bottom : 0) }}
      className="absolute left-4 right-4 min-h-14 flex-row items-center gap-2 rounded-xl bg-[#111827] pl-4 pr-1 dark:bg-[#374151]">
      <Text className="flex-1 text-sm text-white" numberOfLines={2}>
        {text}
      </Text>
      <Pressable accessibilityRole="button" onPress={onUndo} className="h-11 justify-center px-3 active:opacity-60">
        <Text className="text-sm font-semibold text-[#93C5FD]">{undoLabel}</Text>
      </Pressable>
    </View>
  );
}
