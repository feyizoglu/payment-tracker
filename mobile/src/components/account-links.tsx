import { confirmsDelete } from "@ptracker/shared/delete-account";
import { useLang } from "@ptracker/shared/i18n";
import { openBrowserAsync } from "expo-web-browser";
import { useRef, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";

import { BottomSheet } from "@/components/ui/bottom-sheet";
import { DangerLink } from "@/components/ui/danger-link";
import { ErrorBanner } from "@/components/ui/error-banner";
import { PrimaryButton } from "@/components/ui/primary-button";
import { TextField } from "@/components/ui/text-field";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { getApiUrl } from "@/lib/config";

export function AccountLinks() {
  const { lang, t } = useLang();
  const { deleteAccount, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const leaving = useRef(false);

  function start() {
    setTyped("");
    setError(null);
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setError(null);
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await deleteAccount(lang);
    } catch (e) {
      setError(e instanceof ApiError && e.status === 401 ? t.deleteAccountSessionEnded : t.deleteAccountFailed);
      setBusy(false);
      return;
    }
    // Closed first: signing out takes this screen away, and iOS has to finish closing the sheet.
    leaving.current = true;
    setOpen(false);
    setBusy(false);
    if (Platform.OS !== "ios") await leave();
  }

  async function leave() {
    if (!leaving.current) return;
    leaving.current = false;
    try {
      await signOut();
    } catch {
      setError(t.deleteAccountSignOutFailed);
    }
  }

  return (
    <View>
      <Pressable
        accessibilityRole="link"
        className="min-h-11 justify-center"
        onPress={() => void openBrowserAsync(`${getApiUrl()}/privacy#${lang}`)}>
        <Text className="text-center text-base text-gray-700">{t.privacyPolicy}</Text>
      </Pressable>
      <DangerLink label={t.deleteAccount} onPress={start} />

      {error && !open ? <ErrorBanner message={error} /> : null}

      <BottomSheet visible={open} locked={busy} onClose={close} onDismissed={() => void leave()} closeLabel={t.close}>
        <Text accessibilityRole="header" className="text-xl font-semibold text-gray-900">{t.deleteAccount}</Text>
        <Text className="text-sm text-gray-700">{t.deleteAccountWarning}</Text>
        <Text className="text-sm text-gray-700">{t.deleteAccountShared}</Text>
        <TextField
          label={t.deleteAccountConfirm.replace("{word}", t.deleteAccountWord)}
          value={typed}
          onChangeText={setTyped}
          editable={!busy}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {error ? <ErrorBanner message={error} /> : null}
        <PrimaryButton
          tone="danger"
          label={busy ? t.deleteAccountBusy : t.deleteAccount}
          busy={busy}
          disabled={!confirmsDelete(typed, t.deleteAccountWord)}
          onPress={remove}
        />
        <PrimaryButton tone="outline" label={t.cancel} disabled={busy} onPress={close} />
      </BottomSheet>
    </View>
  );
}
