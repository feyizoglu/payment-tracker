import { checkedText, checkItems, ownAssets } from "@ptracker/shared/asset-check";
import { goldUnit, groupByBank, isGoldType } from "@ptracker/shared/economy";
import { useLang } from "@ptracker/shared/i18n";
import { amountInput } from "@ptracker/shared/money";
import type { Asset } from "@ptracker/shared/types";
import { router, useFocusEffect, useNavigation } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { currencyName } from "@/components/asset-row";
import { EconomyGate } from "@/components/lock/economy-gate";
import { ErrorBanner } from "@/components/ui/error-banner";
import { FormScreen } from "@/components/ui/form-screen";
import { TextField } from "@/components/ui/text-field";
import { ApiError } from "@/lib/api";
import { fetchProfile } from "@/lib/auth";
import { useAuth } from "@/lib/auth-context";

function AssetCheck() {
  const { t } = useLang();
  const { api, user } = useAuth();
  const navigation = useNavigation();
  const userId = user?.id;
  const [mine, setMine] = useState<Asset[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // The typed text by asset id, so a reload of the list keeps it.
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [invalid, setInvalid] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);

  // An answer from before another load is out of date.
  const loadId = useRef(0);
  const load = useCallback(async () => {
    const id = ++loadId.current;
    try {
      // After an offline launch the profile is still missing, and without it no asset looks like mine.
      const [list, me] = await Promise.all([
        api.get<Asset[]>("/api/assets"),
        userId ?? fetchProfile((path) => api.get(path)).then((profile) => profile.id),
      ]);
      if (id !== loadId.current) return;
      setMine(ownAssets(list ?? [], me));
      setLoadFailed(false);
    } catch {
      if (id === loadId.current) setLoadFailed(true);
    }
  }, [api, userId]);
  // On every focus, so an asset added from here is in the list on the way back.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const now = new Date();

  async function submit() {
    if (saving.current || !mine) return;
    const checked = checkItems(mine, edits);
    setInvalid(checked.invalid);
    setError(checked.invalid.length > 0 ? t.amountZeroOrMore : null);
    if (checked.invalid.length > 0) return;
    saving.current = true;
    setBusy(true);
    try {
      await api.patch("/api/assets", { items: checked.items });
      if (navigation.isFocused()) return router.canGoBack() ? router.back() : router.replace("/economy");
      // The person has moved on: leave that screen alone, and show what was saved when they come back.
      setEdits({});
      await load();
    } catch (e) {
      const changed = e instanceof ApiError && e.status === 409;
      if (changed) await load();
      setError(changed ? t.assetsChanged : e instanceof Error ? e.message : t.updateFailed);
    }
    saving.current = false;
    setBusy(false);
  }

  return (
    <FormScreen
      title={t.updateAmounts}
      submitLabel={busy ? t.saving : t.save}
      cancelLabel={t.cancel}
      onSubmit={submit}
      busy={busy}
      disabled={!mine?.length}
      loading={mine === null && !loadFailed}
      // Beside the button: at the top of a long list nobody would see it.
      footer={error ? <ErrorBanner message={error} /> : null}>
      {loadFailed ? <ErrorBanner message={t.loadFailed} retryLabel={t.tryAgain} onRetry={load} /> : null}
      <Text className="text-[15px] text-gray-600">{mine?.length === 0 ? t.noAssets : t.updateAmountsHint}</Text>
      {groupByBank(mine ?? []).map((bank) => (
        <View key={bank.bankName} className="gap-3">
          <Text className="text-base font-semibold text-gray-900">{bank.bankName}</Text>
          {bank.assets.map((asset) => {
            const name = currencyName(asset.currency, t);
            return (
              <TextField
                key={asset.id}
                label={isGoldType(asset.currency) ? `${name} (${goldUnit(asset.currency)})` : name}
                accessibilityLabel={`${bank.bankName}, ${name}`}
                value={edits[asset.id] ?? amountInput(asset.amount)}
                onChangeText={(text) => {
                  setEdits((prev) => ({ ...prev, [asset.id]: text }));
                  setInvalid((prev) => prev.filter((id) => id !== asset.id));
                }}
                hint={checkedText(asset.checked_at, now, t) ?? undefined}
                error={invalid.includes(asset.id) ? t.amountZeroOrMore : undefined}
                editable={!busy}
                numeric
              />
            );
          })}
        </View>
      ))}
      {mine ? (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          className="min-h-11 items-center justify-center rounded-xl border border-gray-300 bg-surface active:opacity-60 disabled:opacity-60"
          onPress={() => router.push({ pathname: "/asset-form", params: { own: "1" } })}>
          <Text className="text-[15px] font-semibold text-gray-900">{t.addBankOrAsset}</Text>
        </Pressable>
      ) : null}
    </FormScreen>
  );
}

export default function AssetCheckScreen() {
  return (
    <EconomyGate>
      <AssetCheck />
    </EconomyGate>
  );
}
