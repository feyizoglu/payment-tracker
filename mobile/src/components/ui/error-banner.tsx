import { Pressable, Text, View } from "react-native";

export function ErrorBanner({ message, retryLabel, onRetry }: { message: string; retryLabel?: string; onRetry?: () => void }) {
  return (
    <View className="gap-1 rounded-xl bg-red-50 px-4 py-3">
      <Text className="text-sm text-red-700">{message}</Text>
      {onRetry ? (
        <Pressable accessibilityRole="button" onPress={onRetry} className="min-h-11 justify-center self-start">
          <Text className="text-sm font-semibold text-blue-700">{retryLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
