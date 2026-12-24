import { hasPin } from "@ptracker/shared/app-lock";
import { useLang } from "@ptracker/shared/i18n";
import type { ReactNode } from "react";
import { ScrollView } from "react-native";

import { TabScreen } from "@/components/tab-screen";
import { useAppLock } from "@/lib/app-lock-context";
import { PinScreen } from "./pin-screen";

// Asks for the PIN on every visit; the unlock is shared, so the tab and its own screens ask once.
export function EconomyGate({ children }: { children: ReactNode }) {
  const { t } = useLang();
  const { lock, update, economyUnlocked, unlockEconomy } = useAppLock();

  if (!lock.economyLock || !hasPin(lock) || economyUnlocked) return <>{children}</>;

  return (
    <TabScreen>
      <ScrollView contentContainerClassName="p-4" keyboardShouldPersistTaps="handled">
        <PinScreen
          title={t.pinEconomyTitle}
          onUnlock={async (next) => {
            await update(next);
            unlockEconomy();
          }}
        />
      </ScrollView>
    </TabScreen>
  );
}
