"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import { AddAssetDialog } from "@/components/economy/AssetDialogs";
import { currencyLabel } from "@/components/economy/labels";
import ErrorBanner from "@/components/ui/ErrorBanner";
import { button, card, dialogSize, smallInput } from "@/components/ui/styles";
import { ASSETS_CHANGED_ERROR, checkedText, checkItems, ownAssets } from "@/lib/asset-check";
import { goldUnit, groupByBank, isGoldType } from "@/lib/economy";
import { useLang } from "@/lib/i18n";
import { amountInput } from "@/lib/money";
import { sendJson } from "@/lib/send-json";
import type { Asset, Team } from "@/types";

export default function UpdateAmounts() {
  const { data: session, status } = useSession();
  const { t } = useLang();
  const router = useRouter();
  const meId = (session?.user as { id?: string } | undefined)?.id;
  const [assets, setAssets] = useState<Asset[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // The typed text by asset id, so a reload of the list keeps it.
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [invalid, setInvalid] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [teams, setTeams] = useState<Team[]>([]);
  const saving = useRef(false);
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/");
  }, [status, router]);

  // An answer from before another load is out of date.
  const loadId = useRef(0);
  const load = useCallback(async () => {
    const id = ++loadId.current;
    const res = await fetch("/api/assets").catch(() => null);
    const list: Asset[] | null = res?.ok ? await res.json().catch(() => null) : null;
    if (id !== loadId.current) return;
    if (list) setAssets(list);
    setLoadFailed(!list);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the fetch sets state after its response arrives, not during the effect
    if (status === "authenticated") void load();
  }, [status, load]);

  const mine = ownAssets(assets ?? [], meId);
  const now = new Date();

  // Without the teams the form still adds a personal asset.
  async function startAdding() {
    setAdding(true);
    const res = await fetch("/api/teams").catch(() => null);
    const list: Team[] | null = res?.ok ? await res.json().catch(() => null) : null;
    if (list) setTeams(list);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (saving.current) return;
    const checked = checkItems(mine, edits);
    setInvalid(checked.invalid);
    setError(checked.invalid.length > 0 ? t.amountZeroOrMore : null);
    if (checked.invalid.length > 0) return;
    saving.current = true;
    setBusy(true);
    const refused = await sendJson("/api/assets", "PATCH", { items: checked.items }, t.updateFailed);
    // The person may have left while this was running; do not pull them back.
    if (!open.current) return;
    if (!refused) return router.push("/economy");
    if (refused === ASSETS_CHANGED_ERROR) await load();
    setError(refused === ASSETS_CHANGED_ERROR ? t.assetsChanged : t.updateFailed);
    saving.current = false;
    setBusy(false);
  }

  const addButton = (
    <button type="button" disabled={busy} onClick={() => void startAdding()} className={`${button.outline} ${dialogSize}`}>
      <Plus className="h-5 w-5" />
      {t.addBankOrAsset}
    </button>
  );

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <SiteHeader active="economy" />
      <main className="mx-auto flex max-w-[640px] flex-col gap-5 px-4 pb-12 pt-5 sm:px-6">
        <Link href="/economy" className="inline-flex min-h-11 items-center gap-1 self-start text-sm text-gray-600 hover:text-gray-800">
          <ArrowLeft className="h-4 w-4" />
          {t.economy}
        </Link>
        <div>
          <h1 className="text-2xl font-bold">{t.updateAmounts}</h1>
          <p className="mt-1 text-[15px] text-gray-600">{t.updateAmountsHint}</p>
        </div>
        {loadFailed ? <ErrorBanner message={t.loadFailed} retryLabel={t.tryAgain} onRetry={() => void load()} /> : null}
        {!assets && !loadFailed ? (
          <div role="status" className="flex justify-center py-8">
            <div className="h-6 w-6 animate-spin rounded-full border-4 border-green-600 border-t-transparent" />
          </div>
        ) : null}
        {assets && mine.length === 0 ? (
          <>
            <p className="py-6 text-center text-base text-gray-600">{t.noAssets}</p>
            {addButton}
          </>
        ) : null}
        {mine.length > 0 ? (
          <form onSubmit={save} className="flex flex-col gap-4">
            {groupByBank(mine).map((bank) => (
              <section key={bank.bankName} className={card}>
                <h2 className="truncate px-4 py-3 font-semibold sm:px-5">{bank.bankName}</h2>
                {bank.assets.map((asset) => {
                  const name = currencyLabel(asset.currency, t);
                  const wrong = invalid.includes(asset.id);
                  return (
                    <label key={asset.id} className="flex items-center gap-3 border-t border-gray-100 px-4 py-2.5 sm:px-5">
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-medium">{name}</span>
                        <span className="block text-[13px] text-gray-600">{checkedText(asset.checked_at, now, t)}</span>
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        aria-label={`${bank.bankName}, ${name}`}
                        aria-invalid={wrong}
                        disabled={busy}
                        value={edits[asset.id] ?? amountInput(asset.amount)}
                        onChange={(e) => {
                          setEdits((prev) => ({ ...prev, [asset.id]: e.target.value }));
                          setInvalid((prev) => prev.filter((id) => id !== asset.id));
                        }}
                        className={`${smallInput} max-w-36 text-right tabular-nums aria-invalid:border-red-600`}
                      />
                      <span className="w-9 shrink-0 text-[13px] text-gray-600">
                        {isGoldType(asset.currency) ? goldUnit(asset.currency) : asset.currency}
                      </span>
                    </label>
                  );
                })}
              </section>
            ))}
            {addButton}
            {error ? <ErrorBanner message={error} /> : null}
            <button type="submit" disabled={busy} className={`${button.green} ${dialogSize}`}>
              {busy ? t.saving : t.save}
            </button>
          </form>
        ) : null}
      </main>
      {adding ? (
        <AddAssetDialog teams={teams} meId={meId} bankName="" ownOnly onClose={() => setAdding(false)} onSaved={() => void load()} />
      ) : null}
    </div>
  );
}
