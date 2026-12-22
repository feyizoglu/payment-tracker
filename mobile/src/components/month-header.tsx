import { useLang } from "@ptracker/shared/i18n";
import { Text, View } from "react-native";

import { IconButton } from "@/components/ui/icon-button";
import { formatMonthYear } from "@/lib/calendar";

export function MonthHeader({
  year,
  month,
  onPrev,
  onNext,
  onAdd,
  onOpenGames,
  onOpenWords,
}: {
  year: number;
  month: number; // 0-indexed
  onPrev: () => void;
  onNext: () => void;
  onAdd: () => void;
  onOpenGames?: () => void;
  onOpenWords?: () => void;
}) {
  const { t, lang } = useLang();
  return (
    <View className="h-[52px] flex-row items-center border-b border-gray-200 bg-surface px-2">
      <IconButton icon="back" label={t.previousMonth} onPress={onPrev} />
      <Text className="min-w-[120px] shrink text-center text-lg font-semibold text-gray-900" numberOfLines={1} adjustsFontSizeToFit>
        {formatMonthYear(year, month, lang)}
      </Text>
      <IconButton icon="forward" label={t.nextMonth} onPress={onNext} />
      <View className="flex-1" />
      {onOpenWords ? <IconButton icon="book" label={t.wordsTitle} onPress={onOpenWords} /> : null}
      {onOpenGames ? <IconButton icon="games" label={t.games} onPress={onOpenGames} /> : null}
      <View className="ml-1">
        <IconButton icon="add" label={t.addPayment} onPress={onAdd} filled="brand" />
      </View>
    </View>
  );
}
