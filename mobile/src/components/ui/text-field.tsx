import { TextInput } from "react-native";

import { Field, inputBoxClass } from "@/components/ui/field";

// Single-line text/number input. `numeric` swaps the keyboard only — the value stays a
// string, and parsing/validation belongs to the caller's lib helper, because the
// numeric keyboard still lets the user type "1.2.3" on some devices.
export function TextField({
  label,
  accessibilityLabel = label,
  value,
  onChangeText,
  placeholder,
  hint,
  numeric = false,
  large = false,
  invalid = false,
  autoFocus = false,
  editable = true,
  maxLength,
  autoCapitalize,
  autoCorrect,
}: {
  label?: string;
  accessibilityLabel?: string; // when the caption is drawn outside the field
  value: string;
  onChangeText: (next: string) => void;
  placeholder?: string;
  hint?: string;
  numeric?: boolean;
  large?: boolean; // the one amount a form is about
  invalid?: boolean; // marks the field a form refused
  autoFocus?: boolean;
  editable?: boolean;
  maxLength?: number;
  autoCapitalize?: "none" | "sentences";
  autoCorrect?: boolean;
}) {
  return (
    <Field label={label} hint={hint}>
      <TextInput
        className={`${inputBoxClass} ${large ? "h-[60px] text-[26px] font-bold" : "text-base"} ${editable ? "" : "bg-gray-50 text-gray-400"}`}
        style={invalid ? { borderColor: "#dc2626" } : undefined}
        accessibilityLabel={accessibilityLabel}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#6b7280"
        keyboardType={numeric ? "decimal-pad" : "default"}
        autoFocus={autoFocus}
        editable={editable}
        maxLength={maxLength}
        autoCapitalize={autoCapitalize}
        autoCorrect={autoCorrect}
      />
    </Field>
  );
}
