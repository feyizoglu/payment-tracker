import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";

import { useLang } from "@ptracker/shared/i18n";
import { filterWords, isValidWord, normalizeWord, vocabErrorText, vocabProgress, vocabWordKey, type VocabFilter, type VocabWord } from "@ptracker/shared/vocab";
import { lookupWord } from "@ptracker/shared/word-lookup";
import { fillTemplate } from "@ptracker/shared/word-game";
import { canRace } from "@ptracker/shared/word-race";
import { TabScreen } from "@/components/tab-screen";
import { Pills } from "@/components/ui/pills";
import { PrimaryButton } from "@/components/ui/primary-button";
import { ScreenHeader } from "@/components/ui/screen-header";
import { TextField } from "@/components/ui/text-field";
import { StreakDots } from "@/components/words/word-parts";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { sessionUserId } from "@/lib/session-user";
import { getStoredRaceList, setStoredRaceList } from "@/lib/word-race-storage";

export default function WordsScreen() {
  const { t } = useLang();
  const { api } = useAuth();
  const [words, setWords] = useState<VocabWord[] | null>(null);
  const [raceCopy, setRaceCopy] = useState<VocabWord[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<VocabFilter>("all");
  const [query, setQuery] = useState("");
  const [word, setWord] = useState("");
  const [meaning, setMeaning] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadFailed(false);
    try {
      const list = await api.get<VocabWord[]>("/api/words");
      setWords(list);
      void setStoredRaceList(list);
    } catch {
      setLoadFailed(true);
      const owner = await sessionUserId();
      setRaceCopy(owner ? await getStoredRaceList(owner) : null);
    }
  }, [api]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  async function save() {
    const clean = normalizeWord(word);
    if (!isValidWord(clean)) return setError(t.wordsInvalidWord);
    const known = (words ?? []).find((w) => w.word_key === vocabWordKey(clean));
    if (known) return router.push({ pathname: "/words/[id]", params: { id: known.id } });
    setSaving(true);
    setError(null);
    try {
      const dictionary = await lookupWord(clean);
      const added = await api.post<VocabWord>("/api/words", { word: clean, meaningTr: meaning, dictionary });
      setWord("");
      setMeaning("");
      router.push({ pathname: "/words/[id]", params: { id: added.id } });
    } catch (e) {
      if (e instanceof ApiError && e.code === "duplicate") {
        const existing = (words ?? []).find((w) => w.word_key === vocabWordKey(clean));
        if (existing) return router.push({ pathname: "/words/[id]", params: { id: existing.id } });
      }
      setError(e instanceof ApiError ? vocabErrorText(e.code, e.message, t) : t.updateFailed);
    } finally {
      setSaving(false);
    }
  }

  const progress = vocabProgress(words ?? []);
  const unlearned = progress.total - progress.learned;
  const shown = filterWords(words ?? [], filter, query);
  const raceReady = canRace(words ?? raceCopy ?? []);
  const filters: [VocabFilter, string][] = [["all", t.wordsFilterAll], ["learning", t.wordsFilterLearning], ["learned", t.wordsFilterLearned]];

  return (
    <TabScreen>
      <ScreenHeader title={t.wordsTitle} onBack={() => router.back()} backLabel={t.back} />
      <ScrollView
        className="flex-1 bg-gray-50"
        contentContainerClassName="gap-4 p-4"
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        {loadFailed ? (
          <Pressable onPress={() => void load()}>
            <Text className="text-sm text-gray-700">{t.wordsLoadFailed} <Text className="font-semibold text-emerald-700">{t.wordsRetry}</Text></Text>
          </Pressable>
        ) : null}
        {words === null && !loadFailed ? <ActivityIndicator /> : null}
        <View className="gap-3 rounded-[14px] border border-gray-200 bg-surface p-4">
          <Text className="text-sm text-gray-700">{fillTemplate(progress.total === 1 ? t.wordsProgressOne : t.wordsProgress, { n: String(progress.total), learned: String(progress.learned) })}</Text>
          <View className="h-1.5 overflow-hidden rounded-full bg-gray-200">
            <View className="h-full bg-emerald-700" style={{ width: `${progress.total ? (progress.learned / progress.total) * 100 : 0}%` }} />
          </View>
          <PrimaryButton label={fillTemplate(t.wordsReview, { n: String(unlearned) })} onPress={() => router.push("/words/review")} disabled={unlearned === 0} />
          <PrimaryButton label={t.wordRaceStart} onPress={() => router.push("/words/race")} disabled={!raceReady} />
          {words && !raceReady ? <Text className="text-[13px] text-gray-600">{t.wordRaceNeedWords}</Text> : null}
        </View>
        <View className="gap-3 rounded-[14px] border border-gray-200 bg-surface p-4">
          <Text className="text-[15px] font-semibold text-gray-900">{t.wordsAdd}</Text>
          <TextField value={word} onChangeText={setWord} label={t.wordsWordLabel} autoCapitalize="none" autoCorrect={false} maxLength={60} />
          <TextField value={meaning} onChangeText={setMeaning} label={t.wordsMeaningLabel} maxLength={200} />
          {error ? <Text className="text-sm text-red-700">{error}</Text> : null}
          <PrimaryButton label={saving ? t.wordsSaving : t.wordsSave} onPress={() => void save()} disabled={saving || !word.trim()} />
        </View>
        <TextField value={query} onChangeText={setQuery} label={t.wordsSearch} />
        <Pills value={filter} options={filters.map(([value, label]) => ({ value, label }))} onChange={(next) => setFilter(next as VocabFilter)} />
        {words && words.length === 0 ? <Text className="text-sm text-gray-500">{t.wordsEmpty}</Text> : null}
        {words && words.length > 0 && shown.length === 0 ? <Text className="text-sm text-gray-500">{t.wordsNoMatch}</Text> : null}
        <View className={shown.length > 0 ? "overflow-hidden rounded-[14px] border border-gray-200 bg-surface" : ""}>
          {shown.map((w) => (
            <Pressable key={w.id} onPress={() => router.push({ pathname: "/words/[id]", params: { id: w.id } })} className="flex-row items-center justify-between border-t border-gray-100 px-4 py-3 active:opacity-60">
              <View className="flex-1 pr-3">
                <Text className="text-base font-semibold text-gray-900">{w.word}{w.ipa ? <Text className="text-sm font-normal text-gray-500">  {w.ipa}</Text> : null}</Text>
                {w.meaning_tr ? <Text className="text-sm text-gray-700">{w.meaning_tr}</Text> : null}
              </View>
              <StreakDots word={w} />
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </TabScreen>
  );
}
