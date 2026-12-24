import { ASSETS_CHANGED_ERROR, checkedText, checkItems, ownAssets } from "@ptracker/shared/asset-check";
import { goldUnit, groupByBank, isGoldType } from "@ptracker/shared/economy";
import { useLang } from "@ptracker/shared/i18n";
import { amountInput } from "@ptracker/shared/money";
import type { Asset } from "@ptracker/shared/types";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";

import { currencyName } from "@/components/asset-row";
import { ErrorBanner } from "@/components/ui/error-banner";
import { FormScreen } from "@/components/ui/form-screen";
import { TextField } from "@/components/ui/text-field";
import { useAuth } from "@/lib/auth-context";

export default function AssetCheckScreen() {
  const { t } = useLang();
  const { api, user } = useAuth();
  const [assets, setAssets] = useState<Asset[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // The typed text by asset id, so a reload of the list keeps it.
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [invalid, setInvalid] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);

  const load = useCallback(async () => {
    try {
      setAssets((await api.get<Asset[]>("/api/assets")) ?? []);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, [api]);
  useEffect(() => {
    void load();
  }, [load]);

  const mine = ownAssets(assets ?? [], user?.id);
  const now = new Date();

  async function submit() {
    if (saving.current) return;
    const checked = checkItems(mine, edits);
    setInvalid(checked.invalid);
    setError(checked.invalid.length > 0 ? t.amountZeroOrMore : null);
    if (checked.invalid.length > 0) return;
    saving.current = true;
    setBusy(true);
    try {
      await api.patch("/api/assets", { items: checked.items });
      router.back();
    } catch (e) {
      const changed = e instanceof Error && e.message === ASSETS_CHANGED_ERROR;
      if (changed) await load();
      setError(changed ? t.assetsChanged : e instanceof Error ? e.message : t.updateFailed);
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <FormScreen
      title={t.updateAmounts}
      submitLabel={busy ? t.saving : t.save}
      cancelLabel={t.cancel}
      onSubmit={submit}
      busy={busy}
      disabled={mine.length === 0}
      loading={assets === null && !loadFailed}
      error={error}>
      {loadFailed ? <ErrorBanner message={t.loadFailed} retryLabel={t.tryAgain} onRetry={load} /> : null}
      <Text className="text-[15px] text-gray-600">{assets && mine.length === 0 ? t.noAssets : t.updateAmountsHint}</Text>
      {groupByBank(mine).map((bank) => (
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
                invalid={invalid.includes(asset.id)}
                editable={!busy}
                numeric
              />
            );
          })}
        </View>
      ))}
    </FormScreen>
  );
}
