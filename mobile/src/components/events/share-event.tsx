import { eventShareText } from "@ptracker/shared/event-share";
import { useLang } from "@ptracker/shared/i18n";
import type { EventDetail } from "@ptracker/shared/types";
import { useState } from "react";
import { Share, Switch, Text, View } from "react-native";

import { PrimaryButton } from "@/components/ui/primary-button";

export function ShareEvent({ event }: { event: EventDetail }) {
  const { t } = useLang();
  const [withExpenses, setWithExpenses] = useState(false);
  const [failed, setFailed] = useState(false);
  if (event.expenses.length === 0 && event.settlements.length === 0) return null;

  async function share() {
    setFailed(false);
    try {
      await Share.share({ message: eventShareText(event, t, withExpenses) });
    } catch {
      setFailed(true);
    }
  }

  return (
    <View className="gap-3 rounded-[14px] border border-gray-200 bg-surface p-4">
      <Text className="text-[15px] font-semibold text-gray-900">{t.shareEvent}</Text>
      <View className="flex-row items-center justify-between gap-3">
        <Text className="flex-1 text-sm text-gray-700">{t.shareWithExpenses}</Text>
        <Switch accessibilityLabel={t.shareWithExpenses} value={withExpenses} onValueChange={setWithExpenses} />
      </View>
      <PrimaryButton label={t.share} tone="outline" onPress={share} />
      {failed ? <Text className="text-sm text-red-700">{t.shareFailed}</Text> : null}
    </View>
  );
}
