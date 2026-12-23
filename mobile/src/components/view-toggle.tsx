import { useLang } from "@ptracker/shared/i18n";
import { Pressable, View } from "react-native";

import { Icon } from "@/components/ui/icon";

export type PaymentsView = "list" | "calendar";

export function ViewToggle({ view, onChange }: { view: PaymentsView; onChange: (next: PaymentsView) => void }) {
  const { t } = useLang();
  return (
    <View className="flex-row rounded-xl bg-gray-200 p-0.5">
      {(["list", "calendar"] as const).map((v) => (
        <Pressable
          key={v}
          accessibilityRole="button"
          accessibilityLabel={v === "list" ? t.viewList : t.viewCalendar}
          accessibilityState={{ selected: view === v }}
          onPress={() => onChange(v)}
          className={`h-10 w-11 items-center justify-center rounded-[10px] ${view === v ? "bg-surface" : ""}`}>
          <Icon name={v} size={20} tone="strong" />
        </Pressable>
      ))}
    </View>
  );
}
