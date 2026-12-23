import type { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export function BottomSheet({
  visible,
  locked = false,
  onClose,
  onDismissed,
  closeLabel,
  children,
}: {
  visible: boolean;
  locked?: boolean; // a request is running: its result has to land in this sheet
  onClose: () => void;
  onDismissed?: () => void; // iOS only: the sheet has left the screen
  closeLabel: string;
  children: ReactNode;
}) {
  const { bottom, top } = useSafeAreaInsets();
  const close = () => {
    if (!locked) onClose();
  };
  return (
    <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={close} onDismiss={onDismissed}>
      <KeyboardAvoidingView className="flex-1 bg-[#111827]/45" behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <Pressable className="flex-1" style={{ minHeight: top + 24 }} accessibilityRole="button" accessibilityLabel={closeLabel} onPress={close} />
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
