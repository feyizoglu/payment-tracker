import type { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export function BottomSheet({
  visible,
  onClose,
  onDismissed,
  closeLabel,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  onDismissed?: () => void; // iOS only: the sheet has left the screen
  closeLabel: string;
  children: ReactNode;
}) {
  const { bottom, top } = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={onClose} onDismiss={onDismissed}>
      <KeyboardAvoidingView className="flex-1 bg-[#111827]/45" behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <Pressable className="flex-1" style={{ minHeight: top + 24 }} accessibilityRole="button" accessibilityLabel={closeLabel} onPress={onClose} />
        <ScrollView
          className="shrink grow-0 rounded-t-[20px] bg-surface"
          contentContainerStyle={{ paddingBottom: bottom + 20 }}
          contentContainerClassName="gap-4 px-5 pt-6"
          keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
