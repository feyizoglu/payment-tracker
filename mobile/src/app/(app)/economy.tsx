import { ownAssets } from "@ptracker/shared/asset-check";
import { assetTotalIn, filterAssets, formatPreferred, groupByBank } from "@ptracker/shared/economy";
import { useLang } from "@ptracker/shared/i18n";
import type { Asset, ExchangeRates, FiatCurrency, Team } from "@ptracker/shared/types";
import { fillTemplate } from "@ptracker/shared/word-game";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";

import { BankGroup } from "@/components/bank-group";
import { EconomyGate } from "@/components/lock/economy-gate";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Icon } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { Pills } from "@/components/ui/pills";
import { ScreenHeader } from "@/components/ui/screen-header";
import { SegmentedToggle } from "@/components/ui/segmented-toggle";
import { TabScreen } from "@/components/tab-screen";
import { useAuth } from "@/lib/auth-context";
import { EXCHANGE_RATES_PATH, ratesBanner, restoredRatesStatus, type RatesStatus } from "@/lib/economy-rates";
import {
  getCachedRates,
  getPreferredCurrency,
  setCachedRates,
  setPreferredCurrency,
} from "@/lib/economy-storage";

const DISPLAY_CURRENCIES: FiatCurrency[] = ["TRY", "USD", "EUR", "GBP"];

function EconomyContent() {
  const { t } = useLang();
  const { api, user } = useAuth();
  // Set by a tapped assets reminder. Cleared first, or coming back to this tab would open it again.
  const { check } = useLocalSearchParams<{ check?: string }>();
  useEffect(() => {
    if (!check) return;
    router.setParams({ check: undefined });
    router.push("/asset-check");
  }, [check]);

  const [assets, setAssets] = useState<Asset[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [rates, setRates] = useState<ExchangeRates | null>(null);
  const [ratesStatus, setRatesStatus] = useState<RatesStatus>("idle");
  const [ratesLoading, setRatesLoading] = useState(false);
  const [preferred, setPreferred] = useState<FiatCurrency>("USD");
  const [filter, setFilter] = useState("all");
  const [ready, setReady] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [assetList, teamList] = await Promise.all([
        api.get<Asset[]>("/api/assets"),
        api.get<Team[]>("/api/teams"),
      ]);
      setAssets(assetList ?? []);
      setTeams(teamList ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setReady(true);
    }
  }, [api, t.loadFailed]);

  // Rates come from the cache on open — like the web page, they are never auto-fetched,
  // so an offline launch still shows a total instead of a dash. Re-read on every focus
  // so a manual gold entry made in the modal shows up here.
  const restoreCached = useCallback(async () => {
    const [cached, saved] = await Promise.all([getCachedRates(), getPreferredCurrency()]);
    if (cached) {
      setRates(cached);
      setRatesStatus(restoredRatesStatus);
    }
    if (saved) setPreferred(saved);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      restoreCached();
    }, [load, restoreCached])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const refreshRates = useCallback(async () => {
    setRatesLoading(true);
    try {
      const fresh = await api.get<ExchangeRates>(EXCHANGE_RATES_PATH);
      setRates(fresh);
      setRatesStatus("ok");
      await setCachedRates(fresh);
    } catch {
      // Keep whatever rates are on screen; the banner says they are not current.
      setRatesStatus("error");
    } finally {
      setRatesLoading(false);
    }
  }, [api]);

  const choosePreferred = useCallback(async (next: FiatCurrency) => {
    setPreferred(next);
    await setPreferredCurrency(next);
  }, []);

  // A team the user has left cannot stay the filter, or the list would look empty.
  const activeFilter = filter === "personal" || teams.some((team) => team.id === filter) ? filter : "all";
  const visible = useMemo(() => filterAssets(assets, activeFilter), [assets, activeFilter]);
  const total = useMemo(() => assetTotalIn(visible, preferred, rates), [visible, preferred, rates]);
  const groups = useMemo(() => groupByBank(visible), [visible]);
  const banner = ratesBanner(rates, ratesStatus);

  if (!ready) {
    return (
      <TabScreen className="items-center justify-center bg-surface">
        <ActivityIndicator />
      </TabScreen>
    );
  }

  return (
    <TabScreen>
      <ScreenHeader title={t.economy}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.refreshRates}
          disabled={ratesLoading}
          onPress={refreshRates}
          className="h-11 flex-row items-center gap-2 px-2.5 active:opacity-60">
          <Text className="text-sm text-gray-600">
            {banner.kind === "updated" ? fillTemplate(t.ratesAt, { time: banner.time ?? "" }) : t.refreshRates}
          </Text>
          {ratesLoading ? <ActivityIndicator size="small" /> : <Icon name="refresh" size={20} />}
        </Pressable>
        <IconButton icon="add" label={t.addAsset} filled="green" onPress={() => router.push("/asset-form")} />
      </ScreenHeader>
      <ScrollView
        className="flex-1 bg-gray-50"
        contentContainerClassName="gap-4 p-4 ios:pb-24"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
        {error ? <ErrorBanner message={error} retryLabel={t.tryAgain} onRetry={load} /> : null}

        <View className="gap-3">
          <View>
            <Text className="text-sm text-gray-600">{t.totalAssets}</Text>
            <Text className="text-[34px] font-bold leading-10 text-gray-900" adjustsFontSizeToFit numberOfLines={1}>
              {total == null ? "—" : formatPreferred(total, preferred, t.numberLocale)}
            </Text>
            {banner.kind === "error" ? <Text className="text-[13px] text-red-700">{t.ratesError}</Text> : null}
            {banner.goldError ? <Text className="text-[13px] text-amber-800">{t.goldError}</Text> : null}
          </View>
          <SegmentedToggle
            value={preferred}
            options={DISPLAY_CURRENCIES.map((currency) => ({ value: currency, label: currency }))}
            onChange={(next) => choosePreferred(next as FiatCurrency)}
          />
        </View>

        {teams.length > 0 ? (
          <Pills
            tone="green"
            value={activeFilter}
            options={[
              { value: "all", label: t.all },
              { value: "personal", label: t.personal },
              ...teams.map((team) => ({ value: team.id, label: team.name })),
            ]}
            onChange={setFilter}
          />
        ) : null}

        {/* After an offline launch the profile is missing; the screen itself finds out whose assets are whose. */}
        {(user ? ownAssets(assets, user.id) : assets).length > 0 ? (
          <Pressable
            accessibilityRole="button"
            className="min-h-11 items-center justify-center rounded-xl border border-gray-300 bg-surface active:opacity-60"
            onPress={() => router.push("/asset-check")}>
            <Text className="text-[15px] font-semibold text-gray-900">{t.updateAmounts}</Text>
          </Pressable>
        ) : null}

        {groups.length === 0 ? (
          <Text className="py-6 text-center text-[15px] text-gray-600">{t.noAssets}</Text>
        ) : (
          groups.map((group) => (
            <BankGroup
              key={group.bankName}
              bankName={group.bankName}
              assets={group.assets}
              rates={rates}
              preferredCurrency={preferred}
              currentUserId={user?.id}
              teams={teams}
              onEdit={(asset) => router.push({ pathname: "/asset/[id]", params: { id: asset.id } })}
              onAdd={(bankName) => router.push({ pathname: "/asset-form", params: { bankName } })}
            />
          ))
        )}

        <Pressable
          accessibilityRole="button"
          className="min-h-11 justify-center self-start active:opacity-60"
          onPress={() => router.push("/manual-gold")}>
          <Text className="text-[15px] font-medium text-blue-700">{t.enterGoldPrice}</Text>
        </Pressable>
      </ScrollView>
    </TabScreen>
  );
}

export default function Economy() {
  return (
    <EconomyGate>
      <EconomyContent />
    </EconomyGate>
  );
}
