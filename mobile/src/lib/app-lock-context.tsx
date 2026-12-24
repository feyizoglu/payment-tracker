import { EMPTY_LOCK, type AppLockState } from "@ptracker/shared/app-lock";
import { usePathname } from "expo-router";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import { getStoredLock, setStoredLock } from "@/lib/app-lock-storage";
import { isEconomyPath } from "@/lib/economy-path";

interface AppLockContextValue {
  ready: boolean;
  lock: AppLockState;
  update: (next: AppLockState) => Promise<void>;
  economyUnlocked: boolean;
  unlockEconomy: () => void;
}

const AppLockContext = createContext<AppLockContextValue>({
  ready: false,
  lock: EMPTY_LOCK,
  update: async () => {},
  economyUnlocked: false,
  unlockEconomy: () => {},
});

// The lock belongs to the device, not the session: signing out and back in must not remove it.
export function AppLockProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [lock, setLock] = useState<AppLockState>(EMPTY_LOCK);

  // One unlock for the Economy tab and the screens it opens. It ends once the route is outside them.
  const onEconomy = isEconomyPath(usePathname());
  const [economyUnlocked, setEconomyUnlocked] = useState(false);
  if (economyUnlocked && !onEconomy) setEconomyUnlocked(false);
  const unlockEconomy = useCallback(() => setEconomyUnlocked(true), []);

  useEffect(() => {
    let cancelled = false;
    getStoredLock().then((stored) => {
      if (cancelled) return;
      setLock(stored);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const update = useCallback(async (next: AppLockState) => {
    setLock(next);
    await setStoredLock(next);
  }, []);

  return (
    <AppLockContext.Provider value={{ ready, lock, update, economyUnlocked: economyUnlocked && onEconomy, unlockEconomy }}>
      {children}
    </AppLockContext.Provider>
  );
}

export function useAppLock() {
  return useContext(AppLockContext);
}
