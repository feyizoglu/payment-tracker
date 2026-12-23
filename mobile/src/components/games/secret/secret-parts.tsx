import { Pressable, Text, View, type TextStyle, type ViewStyle } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import {
  SECRET_COLORS,
  SECRET_KEY_ROWS,
  secretCanReveal,
  secretLines,
  secretTriesUsed,
  type SecretMark,
  type SecretRound,
  type SecretSlot,
} from "@ptracker/shared/secret-word";
import { fillTemplate } from "@ptracker/shared/word-game";
import { PrimaryButton } from "@/components/ui/primary-button";

const c = SECRET_COLORS;

function slotStyle(mark: SecretSlot["mark"]): { box: ViewStyle; text: TextStyle } {
  switch (mark) {
    case "hit":
      return { box: { backgroundColor: c.hit, borderRadius: 999 }, text: { color: c.onHit } };
    case "near":
      return { box: { borderBottomWidth: 4, borderBottomColor: c.near }, text: { color: c.ink } };
    case "miss":
      return { box: {}, text: { color: c.miss, textDecorationLine: "line-through" } };
    case "typed":
      return { box: {}, text: { color: c.ink } };
    case "empty":
      return { box: { borderBottomWidth: 2, borderBottomColor: c.slot }, text: { color: c.ink } };
  }
}

export function SecretLetter({ slot, size }: { slot: SecretSlot; size: number }) {
  const { box, text } = slotStyle(slot.mark);
  return (
    <View style={[{ width: size, height: size, alignItems: "center", justifyContent: "center" }, box]}>
      <Text className="font-bold" style={[{ fontSize: size * 0.55 }, text]}>{slot.letter}</Text>
    </View>
  );
}

/** The notebook page; `height` is the space it may fill. */
export function SecretBoard({
  round,
  width,
  height,
}: {
  round: SecretRound;
  width: number;
  height: number;
}) {
  const lines = secretLines(round);
  const lineH = height / lines.length;
  const size = Math.min(lineH, Math.max(16, Math.min(42, lineH - 10, (width - 24) / 5 - 12)));
  return (
    <View style={{ backgroundColor: c.paper, borderRadius: 16, paddingHorizontal: 12 }}>
      {lines.map((line, i) => (
        <View
          key={i}
          style={{
            height: lineH,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
            borderBottomWidth: i < lines.length - 1 ? 1 : 0,
            borderBottomColor: c.line,
          }}>
          {line.map((slot, j) => (
            <SecretLetter key={j} slot={slot} size={size} />
          ))}
        </View>
      ))}
    </View>
  );
}

export function SecretLegend() {
  const { t } = useLang();
  const item = (mark: SecretMark, label: string) => (
    <View key={mark} className="flex-row items-center gap-1.5">
      <SecretLetter slot={{ letter: "A", mark }} size={20} />
      <Text className="text-sm text-gray-700">{label}</Text>
    </View>
  );
  return (
    <View className="flex-row justify-center gap-[18px]">
      {item("hit", t.secretLegendHit)}
      {item("near", t.secretLegendNear)}
      {item("miss", t.secretLegendMiss)}
    </View>
  );
}

function keyLook(mark: SecretMark | undefined): { box: ViewStyle; text: TextStyle } {
  const box: ViewStyle = { backgroundColor: c.key };
  if (mark === "hit") return { box: { backgroundColor: c.hit }, text: { color: c.onHit } };
  if (mark === "near") return { box: { ...box, borderBottomWidth: 4, borderBottomColor: c.near }, text: { color: c.ink } };
  if (mark === "miss") return { box: { backgroundColor: c.keyMiss }, text: { color: c.miss } };
  return { box, text: { color: c.ink } };
}

function Key({
  label,
  spoken,
  mark,
  grow = 1,
  onRelease = false,
  onPress,
}: {
  label: string;
  spoken?: string;
  mark?: SecretMark;
  grow?: number;
  /** Fire on release, so a thumb resting on the key does nothing. */
  onRelease?: boolean;
  onPress: () => void;
}) {
  const look = keyLook(mark);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken ?? label}
      onPressIn={onRelease ? undefined : onPress}
      onPress={onRelease ? onPress : undefined}
      style={[{ flex: grow, height: 50, borderRadius: 7, alignItems: "center", justifyContent: "center" }, look.box]}>
      <Text className="font-semibold" style={[{ fontSize: 17 }, look.text]}>{label}</Text>
    </Pressable>
  );
}

export function SecretReveal({ round, onReveal }: { round: SecretRound; onReveal: () => void }) {
  const { t } = useLang();
  const can = secretCanReveal(round);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !can }}
      disabled={!can}
      onPress={onReveal}
      className="min-h-11 justify-center self-center rounded-xl border border-[#6B7280] px-4"
      style={{ opacity: can ? 1 : 0.4 }}>
      <Text className="text-[15px] font-semibold text-indigo-300">{t.secretReveal}</Text>
    </Pressable>
  );
}

export function SecretKeyboard({
  round,
  marks,
  onKey,
}: {
  round: SecretRound;
  marks: Record<string, SecretMark>;
  onKey: (key: string) => void;
}) {
  const { t } = useLang();
  const rows = SECRET_KEY_ROWS[round.lang];
  return (
    <View style={{ gap: 6 }}>
      {rows.map((row, i) => {
        const last = i === rows.length - 1;
        return (
          <View key={i} style={{ flexDirection: "row", gap: 4 }}>
            {last ? <Key label={t.secretEnterKey} spoken={t.secretEnter} grow={1.6} onRelease onPress={() => onKey("Enter")} /> : null}
            {row.map((letter) => (
              <Key key={letter} label={letter} mark={marks[letter]} onPress={() => onKey(letter)} />
            ))}
            {last ? <Key label={t.secretDeleteKey} spoken={t.secretDelete} grow={1.6} onPress={() => onKey("Backspace")} /> : null}
          </View>
        );
      })}
    </View>
  );
}

export function SecretResult({
  round,
  streak,
  best,
  newBest,
  onNext,
  onBack,
}: {
  round: SecretRound;
  streak: number;
  best: number;
  newBest: boolean;
  onNext: () => void;
  onBack: () => void;
}) {
  const { t } = useLang();
  const won = round.phase === "won";
  return (
    <View className="gap-2">
      <Text className="text-center text-[19px] font-semibold leading-[26px] text-gray-900">
        {won ? fillTemplate(t.secretWon, { n: String(secretTriesUsed(round)) }) : fillTemplate(t.secretLost, { word: round.card.word })}
      </Text>
      {won ? <Text className="text-center text-sm text-gray-700">{fillTemplate(t.secretStreak, { n: String(streak) })}</Text> : null}
      {newBest ? (
        <Text className="text-center text-base font-semibold text-indigo-300">{t.soloNewBest}</Text>
      ) : (
        <Text className="text-center text-sm text-gray-500">{fillTemplate(t.soloBest, { n: String(best) })}</Text>
      )}
      <PrimaryButton label={won ? t.secretNext : t.soloAgain} onPress={onNext} />
      <Pressable accessibilityRole="button" onPress={onBack} className="min-h-12 items-center justify-center active:opacity-60">
        <Text className="text-[17px] font-semibold text-gray-700">{t.soloBackToGames}</Text>
      </Pressable>
    </View>
  );
}
