"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { ChevronLeft, Loader2 } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import PinSetup from "@/components/lock/PinSetup";
import { button, toolSize } from "@/components/ui/styles";
import { useLang } from "@/lib/i18n";
import { prepareGamesOffline } from "@/lib/games-offline";
import {
  checkSession,
  gamesAccess,
  isRememberedSignedIn,
  needsSessionCheck,
  rememberSignedIn,
  type SessionCheck,
} from "@/lib/games-auth";
import { enterGameMode, hasPin, parseLockState, setPin } from "@/lib/app-lock";
import { randomSalt, readLockRaw, sha256Hex, useAppLock, writeLock } from "@/lib/app-lock-store";

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

const noSubscribe = () => () => {};

// Plain <a> for the back link on purpose: offline, a full page load is answered by the
// service worker, a client-side navigation is not.
export default function GamesShell({
  title,
  backHref,
  wide = false,
  children,
}: {
  title?: string;
  backHref?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const { t } = useLang();
  const router = useRouter();
  const { status } = useSession();
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const remembered = useSyncExternalStore(noSubscribe, isRememberedSignedIn, () => false);
  const [sessionCheck, setSessionCheck] = useState<SessionCheck>("pending");
  const checkNeeded = needsSessionCheck(status, online, remembered);
  const access = gamesAccess(status, online, remembered, sessionCheck);
  const lock = useAppLock();
  const pinReady = lock !== null && hasPin(lock);

  // Once per visit: re-entering on every lock change would undo leaving game mode in another tab.
  const enteredRef = useRef(false);
  useEffect(() => {
    if (enteredRef.current || access !== "allow" || !lock || !hasPin(lock)) return;
    enteredRef.current = true;
    if (!lock.gameMode) writeLock(enterGameMode(lock));
  }, [access, lock]);

  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (!e.persisted || !enteredRef.current) return;
      const current = parseLockState(readLockRaw());
      if (hasPin(current) && !current.gameMode) writeLock(enterGameMode(current));
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  useEffect(() => {
    if (!checkNeeded) return;
    let cancelled = false;
    void checkSession().then((result) => {
      if (!cancelled) setSessionCheck(result);
    });
    return () => {
      cancelled = true;
      setSessionCheck("pending");
    };
  }, [checkNeeded]);

  useEffect(() => {
    if (status === "authenticated") rememberSignedIn(true);
    else if (sessionCheck === "none") rememberSignedIn(false);
  }, [status, sessionCheck]);

  useEffect(() => {
    if (access === "signin") router.replace("/");
  }, [access, router]);

  useEffect(() => {
    if (status === "authenticated") void prepareGamesOffline();
  }, [status]);

  return (
    <div className="min-h-screen bg-gray-50">
      <SiteHeader active="games" />
      {access !== "allow" ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
        </div>
      ) : (
        <main className={`mx-auto px-4 py-5 ${wide ? "max-w-[1120px] sm:px-6 lg:py-7" : "max-w-2xl"}`}>
          {lock === null ? null : !pinReady ? (
            <div className="mx-auto max-w-sm space-y-4 py-6">
              <div className="space-y-1 text-center">
                <h1 className="text-2xl font-semibold text-gray-900">{t.pinSetTitle}</h1>
                <p className="text-base text-gray-600">{t.pinSetDesc}</p>
              </div>
              <PinSetup onDone={async (pin) => writeLock(enterGameMode(await setPin(lock, pin, randomSalt(), sha256Hex)))} />
            </div>
          ) : (
            <>
              <div className={`flex items-center gap-1 ${wide ? "mb-5" : "mb-3"}`}>
                {title && backHref && (
                  <a
                    href={backHref}
                    aria-label={t.back}
                    className="-ml-2.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-gray-700 transition hover:bg-gray-100"
                  >
                    <ChevronLeft className="h-6 w-6" />
                  </a>
                )}
                {title && (
                  <h1 className={`min-w-0 flex-1 font-semibold text-gray-900 ${wide ? "text-2xl" : "text-lg"}`}>{title}</h1>
                )}
                <a href="/dashboard" className={`${button.outline} ${toolSize} ml-auto shrink-0`}>
                  {t.gameModeExit}
                </a>
              </div>
              {children}
            </>
          )}
        </main>
      )}
    </div>
  );
}
