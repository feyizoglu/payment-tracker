import { useState } from "react";
import { Text, TextInput, View } from "react-native";

import { useLang } from "@ptracker/shared/i18n";
import { CLUE_ERROR_KEYS, CLUE_MAX_LENGTH, GAME_THEME, validateClue } from "@ptracker/shared/clue-game";
import { GameButton } from "@/components/games/game-button";
import { PassPhone } from "@/components/games/pass-phone";

// One clue giver's turn, on their colour. Mount it with a `key` per giver: the field must
// start empty, never with the last giver's clue in it.
export function ClueWrite({
  giver,
  word,
  revealed,
  onReveal,
  onSubmit,
}: {
  giver: string;
  word: string;
  /** The giver tapped Show the word. */
  revealed: boolean;
  onReveal: () => void;
  onSubmit: (clue: string) => void;
}) {
  const { t } = useLang();
  const [clue, setClue] = useState("");
  const error = validateClue(clue);
  // An empty field only keeps Done disabled; the other errors are said.
  const said = error === "empty" ? null : error;
  const ink = { color: GAME_THEME.ink };
  const submit = () => {
    if (error === null) onSubmit(clue);
  };

  return (
    <PassPhone name={giver} revealed={revealed} revealLabel={t.clueShowWord} onReveal={onReveal}>
      <View className="gap-1">
        <Text className="text-center font-normal text-[15px]" style={ink}>
          {t.clueTheWord}
        </Text>
        <Text className="text-center text-[44px] font-bold leading-[52px]" style={ink}>
          {word}
        </Text>
      </View>
      <View className="gap-2">
        <Text className="text-sm font-semibold" style={ink}>
          {t.clueYourClue}
        </Text>
        <TextInput
          value={clue}
          onChangeText={setClue}
          onSubmitEditing={submit}
          accessibilityLabel={t.clueYourClue}
          // No suggestion strip, so the next giver is not offered this clue. Not a password
          // keyboard: some Samsung keyboards drop ş, ğ, ı, ö, ç and ü there.
          autoCorrect={false}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          importantForAutofill="no"
          returnKeyType="done"
          maxLength={CLUE_MAX_LENGTH}
          className="h-14 rounded-[14px] px-4 py-0 text-xl font-semibold"
          style={{ color: GAME_THEME.ink, backgroundColor: "#FFFFFF" }}
        />
        <Text className="text-sm" style={ink}>
          {t.clueClueHint}
        </Text>
        {said ? (
          <Text className="text-sm font-semibold" style={ink} accessibilityRole="alert" accessibilityLiveRegion="polite">
            {t[CLUE_ERROR_KEYS[said]]}
          </Text>
        ) : null}
      </View>
      <View className="mt-auto">
        <GameButton label={t.clueDone} onPress={submit} disabled={error !== null} />
      </View>
    </PassPhone>
  );
}
