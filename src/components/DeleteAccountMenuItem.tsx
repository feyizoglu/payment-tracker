"use client";

import { useState, type FormEvent } from "react";
import { UserX } from "lucide-react";
import ErrorBanner from "@/components/ui/ErrorBanner";
import Modal from "@/components/ui/Modal";
import { button, dialogSize, input, label } from "@/components/ui/styles";
import { confirmsDelete } from "@/lib/delete-account";
import { useLang } from "@/lib/i18n";
import { signOutWithPushCleanup } from "@/lib/web-push-client";
import { clearRaceList } from "@/lib/word-race-list";

export default function DeleteAccountMenuItem() {
  const { t } = useLang();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-2 border-t border-gray-200 px-3 py-2 text-sm text-red-500 transition hover:bg-red-50"
      >
        <UserX className="h-4 w-4" />
        {t.deleteAccount}
      </button>
      {open ? <DeleteAccountDialog onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function DeleteAccountDialog({ onClose }: { onClose: () => void }) {
  const { lang, t } = useLang();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Why signing out is all that is left to do; the button then does only that.
  const [over, setOver] = useState<string | null>(null);
  const ready = !busy && (over !== null || confirmsDelete(typed, t.deleteAccountWord));

  async function leave(ifItFails: string) {
    setOver(ifItFails);
    try {
      await signOutWithPushCleanup();
    } catch {
      setError(ifItFails);
      setBusy(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    if (over) return leave(over);
    const res = await fetch("/api/users/me", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lang }),
    }).catch(() => null);
    if (res?.ok) {
      clearRaceList();
      return leave(t.deleteAccountSignOutFailed);
    }
    // 401: the session expired, or an earlier attempt worked and its answer got lost.
    const ended = res?.status === 401 ? t.deleteAccountSessionEnded : null;
    setOver(ended);
    setError(ended ?? t.deleteAccountFailed);
    setBusy(false);
  }

  return (
    <Modal title={t.deleteAccount} locked={busy} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <p className="text-sm text-gray-700">{t.deleteAccountWarning}</p>
        <p className="text-sm text-gray-700">{t.deleteAccountShared}</p>
        <label className={label}>
          {t.deleteAccountConfirm.replace("{word}", t.deleteAccountWord)}
          <input
            name="confirm"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            className={input}
          />
        </label>
        {error ? <ErrorBanner message={error} /> : null}
        <button type="submit" disabled={!ready} className={`${button.danger} ${dialogSize}`}>
          {over ? t.signOut : busy ? t.deleteAccountBusy : t.deleteAccount}
        </button>
        <button type="button" disabled={busy} onClick={onClose} className={`${button.outline} ${dialogSize}`}>
          {t.cancel}
        </button>
      </form>
    </Modal>
  );
}
