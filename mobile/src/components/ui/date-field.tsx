import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Platform, Pressable, Text } from "react-native";

import { localeFor, useLang } from "@ptracker/shared/i18n";

import { Field, inputBoxClass } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { fromIsoDate, toIsoDate } from "@/lib/dates";

// Date input speaking 'yyyy-MM-dd' in and out. The native picker is mounted only while
// open: on Android it *is* the dialog, so leaving it mounted would reopen it.
// On iOS it is a calendar under the field, which stays until the field is tapped again: changing
// its month or year reports a date too.
const IOS = Platform.OS === "ios";

export function DateField({
  label,
  value,
  onChange,
  hint,
  formatValue,
}: {
  label: string;
  value: string; // 'yyyy-MM-dd'
  onChange: (next: string) => void;
  hint?: string;
  formatValue?: (value: string) => string;
}) {
  const { lang } = useLang();
  const [open, setOpen] = useState(false);

  function handleChange(event: DateTimePickerEvent, picked?: Date) {
    if (!IOS) setOpen(false);
    // Android reports a cancelled dialog as "dismissed" and still passes the old date.
    if (event.type === "dismissed" || !picked) return;
    onChange(toIsoDate(picked));
  }

  return (
    <Field label={label} hint={hint}>
      <Pressable className={`${inputBoxClass} flex-row items-center justify-between`} onPress={() => setOpen((was) => !(IOS && was))}>
        <Text className="shrink text-base text-gray-900" numberOfLines={1}>{formatValue ? formatValue(value) : value}</Text>
        <Icon name="calendar" size={18} />
      </Pressable>
      {open ? (
        <DateTimePicker
          value={fromIsoDate(value)}
          mode="date"
          display={IOS ? "inline" : "default"}
          locale={localeFor(lang)}
          onChange={handleChange}
        />
      ) : null}
    </Field>
  );
}
