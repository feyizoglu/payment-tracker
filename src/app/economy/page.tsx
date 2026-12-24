"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import TeamsDialog from "@/components/TeamsDialog";
import { AddAssetDialog, EditAssetDialog, ManualGoldDialog } from "@/components/economy/AssetDialogs";
import BankCard from "@/components/economy/BankCard";
import ErrorBanner from "@/components/ui/ErrorBanner";
import Pills from "@/components/ui/Pills";
import Segmented from "@/components/ui/Segmented";
import { button, toolSize } from "@/components/ui/styles";
import { ownAssets } from "@/lib/asset-check";
import { assetTotalIn, FIAT_CURRENCIES, filterAssets, formatPreferred, groupByBank } from "@/lib/economy";
import { useLang } from "@/lib/i18n";
import { myColorFromTeams } from "@/lib/teams";
import { fillTemplate } from "@/lib/word-game";
import type { Asset, ExchangeRates, FiatCurrency, Team } from "@/types";

const CURRENCY_KEY = "economy_preferred_currency";
const RATES_KEY = "economy_rates";

type Open = { kind: "teams" | "gold" } | { kind: "add"; bankName: string } | { kind: "edit"; asset: Asset };

export default function Economy() {
  const { data: session, status } = useSession();
  const { t } = useLang();
  const router = useRouter();
  const [assets, setAssets] = useState<Asset[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [ready, setReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [rates, setRates] = useState<ExchangeRates | null>(null);
  const [ratesLoading, setRatesLoading] = useState(false);
  const [ratesFailed, setRatesFailed] = useState(false);
  const [preferred, setPreferred] = useState<FiatCurrency>("USD");
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState<Open | null>(null);
  const [pickedColor, setPickedColor] = useState<string | null>(null);
  const meId = (session?.user as { id?: string } | undefined)?.id;

  useEffect(() => {
    const saved = localStorage.getItem(CURRENCY_KEY) as FiatCurrency | null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is only readable after hydration
    if (saved && FIAT_CURRENCIES.includes(saved)) setPreferred(saved);
    const cached = localStorage.getItem(RATES_KEY);
    if (!cached) return;
    try {
      setRates(JSON.parse(cached));
    } catch {
      // A malformed cache is the same as none.
    }
  }, []);

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/");
  }, [status, router]);

  const loadAssets = useCallback(async () => {
    const res = await fetch("/api/assets").catch(() => null);
    if (res?.ok) setAssets(await res.json());
    setLoadFailed(!res?.ok);
    setReady(true);
  }, []);
  const loadTeams = useCallback(async () => {
    const res = await fetch("/api/teams").catch(() => null);
    if (res?.ok) setTeams(await res.json());
  }, []);
  useEffect(() => {
    if (status !== "authenticated") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the fetches set state after their responses arrive, not during the effect
    void loadAssets();
    void loadTeams();
  }, [status, loadAssets, loadTeams]);

  const storeRates = (next: ExchangeRates) => {
    setRates(next);
    setRatesFailed(false);
    localStorage.setItem(RATES_KEY, JSON.stringify(next));
  };

  async function refreshRates() {
    setRatesLoading(true);
    const res = await fetch("/api/exchange-rates").catch(() => null);
    const next = res?.ok ? await res.json().catch(() => null) : null;
    if (next && !next.error) storeRates(next);
    else setRatesFailed(true);
    setRatesLoading(false);
  }

  if (status === "loading" || status === "unauthenticated") {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-green-600 border-t-transparent" />
      </div>
    );
  }

  // A team the user has left cannot stay the filter, or the page would look empty.
  const activeFilter = filter === "personal" || teams.some((team) => team.id === filter) ? filter : "all";
  const shown = filterAssets(assets, activeFilter);
  const total = rates ? assetTotalIn(shown, preferred, rates) : null;
  const close = () => setOpen(null);
  const time = rates
    ? new Date(rates.fetchedAt).toLocaleTimeString(t.numberLocale, { hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <SiteHeader active="economy" onTeams={() => setOpen({ kind: "teams" })} />
      <main className="mx-auto flex max-w-[1120px] flex-col gap-5 px-4 pb-12 pt-5 sm:px-6 lg:gap-6 lg:pt-7">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div>
            <h1 className="font-medium text-gray-600">{t.totalAssets}</h1>
            <p className="text-[34px] font-bold leading-10 tabular-nums sm:text-[40px] sm:leading-[46px]">
              {total == null ? "—" : formatPreferred(total, preferred, t.numberLocale)}
            </p>
            {ratesFailed ? <p className="text-sm text-late">{t.ratesError}</p> : null}
            {rates?.goldError ? <p className="text-sm text-note">{t.goldError}</p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {time ? <span className="text-sm text-gray-600">{fillTemplate(t.ratesAt, { time })}</span> : null}
            <button type="button" disabled={ratesLoading} onClick={() => void refreshRates()} className={`${button.outline} ${toolSize}`}>
              {t.refreshRates}
            </button>
            {ownAssets(assets, meId).length > 0 ? (
              <button type="button" onClick={() => router.push("/economy/update")} className={`${button.outline} ${toolSize}`}>
                {t.updateAmounts}
              </button>
            ) : null}
            <button type="button" onClick={() => setOpen({ kind: "gold" })} className={`${button.outline} ${toolSize}`}>
              {t.enterGoldPrice}
            </button>
            <button type="button" onClick={() => setOpen({ kind: "add", bankName: "" })} className={`${button.green} ${toolSize}`}>
              <Plus className="h-5 w-5" />
              {t.addAsset}
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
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
          <div className="w-full sm:w-[278px]">
            <Segmented
              fill
              label={t.preferredCurrency}
              value={preferred}
              options={(["TRY", "USD", "EUR", "GBP"] as const).map((c) => ({ value: c, content: c }))}
              onChange={(next) => {
                setPreferred(next as FiatCurrency);
                localStorage.setItem(CURRENCY_KEY, next);
              }}
            />
          </div>
        </div>
        {loadFailed ? <ErrorBanner message={t.loadFailed} retryLabel={t.tryAgain} onRetry={() => void loadAssets()} /> : null}
        {ready && !loadFailed && shown.length === 0 ? <p className="py-6 text-center text-base text-gray-600">{t.noAssets}</p> : null}
        {groupByBank(shown).map((bank) => (
          <BankCard
            key={bank.bankName}
            bankName={bank.bankName}
            assets={bank.assets}
            rates={rates}
            preferred={preferred}
            meId={meId}
            teams={teams}
            onEdit={(asset) => setOpen({ kind: "edit", asset })}
            onAdd={() => setOpen({ kind: "add", bankName: bank.bankName })}
          />
        ))}
      </main>

      {open?.kind === "add" ? (
        <AddAssetDialog teams={teams} meId={meId} bankName={open.bankName} onClose={close} onSaved={() => void loadAssets()} />
      ) : null}
      {open?.kind === "edit" ? <EditAssetDialog asset={open.asset} onClose={close} onSaved={() => void loadAssets()} /> : null}
      {open?.kind === "gold" ? <ManualGoldDialog rates={rates} onClose={close} onApply={storeRates} /> : null}
      {open?.kind === "teams" ? (
        <TeamsDialog
          teams={teams}
          currentUserColor={pickedColor ?? myColorFromTeams(teams, meId)}
          onClose={close}
          onCreated={() => void loadTeams()}
          onColorChanged={setPickedColor}
        />
      ) : null}
    </div>
  );
}
