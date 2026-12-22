import { router } from "expo-router";
import { ReactNode } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ErrorBanner } from "@/components/ui/error-banner";
import { PrimaryButton } from "@/components/ui/primary-button";

// Shared chrome for every modal form: header with a cancel action, error banner,
// scrollable body that stays clear of the keyboard, and a pinned submit bar. The
// screens themselves only supply fields and a submit handler.
export function FormScreen({
  title,
  submitLabel,
  onSubmit,
  busy = false,
  disabled = false,
  loading = false,
  error,
  cancelLabel,
  footer,
  children,
}: {
  title: string;
  submitLabel: string;
  onSubmit: () => void;
  busy?: boolean;
  disabled?: boolean;
  loading?: boolean;
  error?: string | null;
  cancelLabel: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const { top, bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      className="flex-1 bg-surface"
      style={{ paddingTop: top }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View className="flex-row items-center justify-between h-[52px] border-b border-gray-200 px-2">
        <Pressable accessibilityRole="button" onPress={() => router.back()} disabled={busy} className="h-11 w-[76px] justify-center pl-2">
          <Text className={`text-base ${busy ? "text-gray-400" : "text-gray-700"}`}>{cancelLabel}</Text>
        </Pressable>
        <Text className="shrink text-[17px] font-semibold text-gray-900" numberOfLines={1}>{title}</Text>
        {/* Balances the cancel action so the title stays centred. */}
        <View className="w-[76px]" />
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator />
        </View>
      ) : (
        <>
          <ScrollView className="flex-1" contentContainerClassName="gap-[18px] p-4" keyboardShouldPersistTaps="handled">
            {error ? (
              <ErrorBanner message={error} />
            ) : null}
            {children}
          </ScrollView>

          <View className="gap-2.5 border-t border-gray-200 px-4 pt-3" style={{ paddingBottom: Math.max(bottom, 12) }}>
            {footer}
            <PrimaryButton label={submitLabel} onPress={onSubmit} busy={busy} disabled={disabled} />
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
}
