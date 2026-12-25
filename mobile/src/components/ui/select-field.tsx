import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Field, inputBoxClass } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

// React Native has no native <select>, so the closed state is a Pressable that looks
// like an input and the open state is a bottom sheet of options.
export function SelectField({
  label,
  value,
  options,
  onChange,
  hint,
  placeholder = "—",
  large = false,
}: {
  label?: string;
  value: string;
  options: SelectOption[];
  onChange: (next: string) => void;
  hint?: string;
  placeholder?: string;
  large?: boolean; // as tall as a large TextField beside it
}) {
  const [open, setOpen] = useState(false);
  const { bottom } = useSafeAreaInsets();
  const selected = options.find((o) => o.value === value);

  return (
    <Field label={label} hint={hint}>
      <Pressable accessibilityRole="button" className={`${inputBoxClass} ${large ? "h-[60px]" : ""} flex-row items-center justify-between`} onPress={() => setOpen(true)}>
        <Text className={selected ? "text-base text-gray-900" : "text-base text-gray-500"}>
          {selected?.label ?? placeholder}
        </Text>
        <Icon name="down" size={18} />
      </Pressable>

      <Modal visible={open} transparent statusBarTranslucent navigationBarTranslucent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable className="flex-1 justify-end bg-[#111827]/45" onPress={() => setOpen(false)}>
          {/* Swallows the press so tapping inside the sheet doesn't close it. */}
          <Pressable className="max-h-[70%] rounded-t-[20px] bg-surface pt-2" style={{ paddingBottom: bottom + 12 }} onPress={() => {}}>
            <View className="mb-2 h-1 w-10 self-center rounded-full bg-gray-200" />
            {label ? <Text className="px-4 pb-2 text-sm font-medium text-gray-700">{label}</Text> : null}
            <ScrollView>
              {options.map((option) => (
                <Pressable
                  key={option.value}
                  className="flex-row items-center justify-between min-h-12 px-4 py-3"
                  onPress={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}>
                  <Text
                    className={
                      option.value === value ? "text-base font-semibold text-blue-700" : "text-base text-gray-800"
                    }>
                    {option.label}
                  </Text>
                  {option.value === value ? <Icon name="check" size={18} /> : null}
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </Field>
  );
}
