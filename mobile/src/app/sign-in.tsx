import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, View } from 'react-native';
import {
  GoogleSignin,
  isErrorWithCode,
  statusCodes,
} from '@react-native-google-signin/google-signin';

import { useLang } from '@ptracker/shared/i18n';

import { useAuth } from '@/lib/auth-context';
import { getGoogleClientId, getGoogleIosClientId } from '@/lib/config';

// `webClientId` must be the WEB OAuth client — the id_token it mints carries
// that client as its audience, which is exactly what the backend allowlists
// (AUTH_GOOGLE_ID, see src/lib/mobile-auth.ts). The Android OAuth client only
// has to exist in the same Google project (package + signing SHA-1); its id is
// never referenced here. iOS does need its own client id to open the sign-in.
//
// Configured lazily rather than at module load so a missing env var surfaces as
// an error banner on the button instead of crashing the route on import.
let configured = false;
function configureOnce() {
  if (configured) return;
  GoogleSignin.configure({
    webClientId: getGoogleClientId(),
    ...(Platform.OS === 'ios' ? { iosClientId: getGoogleIosClientId() } : null),
  });
  configured = true;
}

export default function SignIn() {
  const { t } = useLang();
  const { signInWithGoogleIdToken } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onPress() {
    setBusy(true);
    setError(null);
    try {
      configureOnce();
      await GoogleSignin.hasPlayServices();
      const res = await GoogleSignin.signIn();
      // The user dismissing the account chooser is not an error — leave the
      // screen exactly as it was.
      if (res.type !== 'success') return;
      if (!res.data.idToken) {
        setError(t.signInNoIdToken);
        return;
      }
      await signInWithGoogleIdToken(res.data.idToken);
    } catch (e) {
      if (isErrorWithCode(e) && e.code === statusCodes.SIGN_IN_CANCELLED) return;
      setError(e instanceof Error ? e.message : t.signInFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View className="flex-1 items-center justify-center gap-4 bg-surface p-6">
      <Text className="text-2xl font-bold text-gray-900">PayTrack</Text>
      {busy ? (
        <ActivityIndicator />
      ) : (
        <Pressable onPress={onPress} accessibilityRole="button" className="min-h-[52px] justify-center rounded-xl bg-brand px-6 active:opacity-80">
          <Text className="text-base font-semibold text-brand-fg">{t.signIn}</Text>
        </Pressable>
      )}
      {error ? <Text className="text-center text-sm text-red-700">{error}</Text> : null}
    </View>
  );
}
