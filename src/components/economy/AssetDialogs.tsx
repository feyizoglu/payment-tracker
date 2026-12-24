"use client";

import { useState, type FormEvent } from "react";
import { currencyLabel } from "@/components/economy/labels";
import ErrorBanner from "@/components/ui/ErrorBanner";
import Modal from "@/components/ui/Modal";
import Pills from "@/components/ui/Pills";
import Segmented from "@/components/ui/Segmented";
import { amountInput, button, dialogSize, input, label } from "@/components/ui/styles";
import {
  assetEditState,
  assetEditToBody,
  assetFormToBody,
  emptyAssetForm,
  validateAssetEdit,
  validateAssetForm,
  type AssetFormState,
} from "@/lib/asset-form";
import {
  FIAT_CURRENCIES,
  FIAT_SYMBOLS,
  GOLD_TYPES,
  goldPricesInTRY,
  goldUnit,
  isGoldType,
  goldPricesValid,
  manualGoldToRates,
} from "@/lib/economy";
import { useLang, type Translations } from "@/lib/i18n";
import { assignableMembers } from "@/lib/payment-form";
import { sendJson } from "@/lib/send-json";
import type { Asset, Currency, ExchangeRates, GoldType, Team } from "@/types";

function amountTitle(currency: Currency, t: Translations): string {
  return `${t.amount} (${isGoldType(currency) ? goldUnit(currency as GoldType) : currency})`;
}

function useSend({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function send(problem: string | null, url: string, method: "POST" | "PATCH" | "DELETE", body?: unknown) {
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    const refused = await sendJson(url, method, body, t.updateFailed);
    setBusy(false);
    if (refused) return setError(refused);
    onClose();
    onSaved();
  }
  return { t, busy, error, send, messages: { fillRequired: t.fillRequired, amountPositive: t.amountPositive, amountZeroOrMore: t.amountZeroOrMore } };
}

export function AddAssetDialog({
  teams,
  meId,
  bankName,
  ownOnly = false,
  onClose,
  onSaved,
}: {
  teams: Team[];
  meId?: string;
  bankName: string;
  ownOnly?: boolean; // for a page that lists only own assets: one added for a member would seem lost
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t, busy, error, send, messages } = useSend({ onClose, onSaved });
  const [form, setForm] = useState(() => emptyAssetForm({ bankName }));
  const set = (patch: Partial<AssetFormState>) => setForm((prev) => ({ ...prev, ...patch }));
  const members = ownOnly ? [] : assignableMembers(teams, form.teamId, meId);
  const gold = isGoldType(form.currency);

  function submit(e: FormEvent) {
    e.preventDefault();
    void send(validateAssetForm(form, messages), "/api/assets", "POST", assetFormToBody(form));
  }

  return (
    <Modal title={t.addAssetTitle} locked={busy} onClose={onClose}>
      {error ? <ErrorBanner message={error} /> : null}
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className={label}>
          {t.bankName}
          <input
            autoFocus={!bankName}
            type="text"
            placeholder={t.bankNamePlaceholder}
            value={form.bankName}
            onChange={(e) => set({ bankName: e.target.value })}
            className={input}
          />
        </label>
        <div className="space-y-1.5">
          <p className="text-sm font-medium text-gray-700">{t.currency}</p>
          <Segmented
            fill
            label={t.currency}
            value={form.currency}
            options={FIAT_CURRENCIES.map((c) => ({ value: c, content: `${FIAT_SYMBOLS[c]} ${c}` }))}
            onChange={(next) => set({ currency: next as Currency })}
          />
        </div>
        <label className={label}>
          {t.goldTypeLabel}
          <select value={gold ? form.currency : ""} onChange={(e) => set({ currency: e.target.value as Currency })} className={input}>
            <option value="" disabled>
              —
            </option>
            {GOLD_TYPES.map((g) => (
              <option key={g.value} value={g.value}>
                {t[g.labelKey]}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          {amountTitle(form.currency, t)}
          <input
            autoFocus={!!bankName}
            type="text"
            inputMode="decimal"
            placeholder="0,00"
            value={form.amount}
            onChange={(e) => set({ amount: e.target.value })}
            className={amountInput}
          />
        </label>
        {teams.length > 0 ? (
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-gray-700">{t.addWhere}</p>
            <Pills
              tone="green"
              value={form.teamId}
              options={[{ value: "", label: t.personalOption }, ...teams.map((team) => ({ value: team.id, label: team.name }))]}
              onChange={(teamId) => set({ teamId, targetUserId: "" })}
            />
          </div>
        ) : null}
        {members.length > 0 ? (
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-gray-700">{t.addForWhom}</p>
            <Pills
              tone="green"
              value={form.targetUserId}
              options={[{ value: "", label: t.myself }, ...members.map((m) => ({ value: m.userId, label: m.name }))]}
              onChange={(targetUserId) => set({ targetUserId })}
            />
          </div>
        ) : null}
        <button type="submit" disabled={busy} className={`${button.green} ${dialogSize}`}>
          {busy ? t.addingAsset : t.addAsset}
        </button>
      </form>
    </Modal>
  );
}

export function EditAssetDialog({ asset, onClose, onSaved }: { asset: Asset; onClose: () => void; onSaved: () => void }) {
  const { t, busy, error, send, messages } = useSend({ onClose, onSaved });
  const [form, setForm] = useState(() => assetEditState(asset));
  const [deleting, setDeleting] = useState(false);
  const url = `/api/assets/${asset.id}`;

  function submit(e: FormEvent) {
    e.preventDefault();
    void send(validateAssetEdit(form, messages), url, "PATCH", assetEditToBody(form));
  }

  return (
    <Modal title={t.editAsset} subtitle={currencyLabel(asset.currency, t)} locked={busy} onClose={onClose}>
      {error ? <ErrorBanner message={error} /> : null}
      {deleting ? (
        <>
          <p className="text-base text-gray-900">{t.assetDeleteConfirm}</p>
          <div className="flex gap-2.5">
            <button type="button" disabled={busy} onClick={() => setDeleting(false)} className={`${button.outline} ${dialogSize} flex-1`}>
              {t.cancel}
            </button>
            <button type="button" disabled={busy} onClick={() => void send(null, url, "DELETE")} className={`${button.danger} ${dialogSize} flex-1`}>
              {t.deleteAsset}
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <label className={label}>
            {t.bankName}
            <input type="text" value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} className={input} />
          </label>
          <label className={label}>
            {amountTitle(asset.currency, t)}
            <input
              autoFocus
              type="text"
              inputMode="decimal"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              className={amountInput}
            />
          </label>
          <button type="submit" disabled={busy} className={`${button.green} ${dialogSize}`}>
            {busy ? t.saving : t.save}
          </button>
          <button type="button" disabled={busy} onClick={() => setDeleting(true)} className="h-11 self-start text-base font-medium text-late">
            {t.deleteAsset}
          </button>
        </form>
      )}
    </Modal>
  );
}

// For when the gold price feed is down: today's prices in lira become the rates.
export function ManualGoldDialog({
  rates,
  onClose,
  onApply,
}: {
  rates: ExchangeRates | null;
  onClose: () => void;
  onApply: (updated: ExchangeRates) => void;
}) {
  const { t } = useLang();
  const [error, setError] = useState<string | null>(null);
  const usable = rates && rates.TRY > 0 ? rates : null;
  const [values, setValues] = useState<Partial<Record<GoldType, string>>>(() => {
    if (!usable) return {};
    const prices = goldPricesInTRY(usable);
    return Object.fromEntries(GOLD_TYPES.map((g) => [g.value, prices[g.value] ? String(prices[g.value]) : ""]));
  });

  return (
    <Modal title={t.manualGoldTitle} onClose={onClose}>
      {usable ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!goldPricesValid(values)) return setError(t.amountPositive);
            onApply(manualGoldToRates(usable, values, new Date().toISOString()));
            onClose();
          }}
          className="flex flex-col gap-4"
        >
          {error ? <ErrorBanner message={error} /> : null}
          <p className="text-sm text-gray-600">{t.manualGoldDesc}</p>
          {GOLD_TYPES.map((g) => (
            <label key={g.value} className={label}>
              {t[g.labelKey]} (₺)
              <input
                type="text"
                inputMode="decimal"
                placeholder="0"
                value={values[g.value] ?? ""}
                onChange={(e) => setValues((prev) => ({ ...prev, [g.value]: e.target.value }))}
                className={input}
              />
            </label>
          ))}
          <button type="submit" className={`${button.green} ${dialogSize}`}>
            {t.manualGoldApply}
          </button>
        </form>
      ) : (
        <p className="text-base text-note">{t.manualGoldNoTRY}</p>
      )}
    </Modal>
  );
}
