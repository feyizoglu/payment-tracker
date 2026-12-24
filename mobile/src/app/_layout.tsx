import '../../tailwind.css';

import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider } from 'expo-router';
import { useFonts } from 'expo-font';
import { useLastNotificationResponse } from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, useColorScheme, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { LanguageProvider, type Lang } from '@ptracker/shared/i18n';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AppLockProvider, useAppLock } from '@/lib/app-lock-context';
import { AuthProvider, useAuth } from '@/lib/auth-context';
import { APP_FONTS } from '@/lib/fonts';
import { getStoredLanguage, setStoredLanguage } from '@/lib/language-storage';
import { applyTheme, getStoredTheme } from '@/lib/theme-storage';
import { editFromNotificationData, monthFromNotificationData, opensAssetCheck, opensWordsReview } from '@/lib/push';

SplashScreen.preventAutoHideAsync();

// Auth-gated navigator. Expo Router requires the root layout to render a
// navigator, so gating is done with Stack.Protected guards rather than by
// conditionally rendering a screen component.
function RootNavigator() {
  const { ready, isAuthenticated } = useAuth();
  const { ready: lockReady, lock } = useAppLock();
  const lastNotification = useLastNotificationResponse();
  // The hook keeps returning the last tap for the life of the process; without this a
  // sign-out and sign-in would replay it.
  const handledTapRef = useRef<string | null>(null);

  // A tapped payment reminder opens the Payments tab on the month it is about, and that tab opens
  // the edit form when it asks for the date and amount of one payment; the My Words
  // nudge opens the review and the assets reminder the amounts, which game mode keeps closed.
  useEffect(() => {
    // Wait for the saved lock too: until it loads only the spinner is mounted and game mode is unknown.
    if (!ready || !lockReady || !isAuthenticated || !lastNotification) return;
    const { request } = lastNotification.notification;
    if (handledTapRef.current === request.identifier) return;
    handledTapRef.current = request.identifier;
    if (opensWordsReview(request.content.data)) {
      if (!lock.gameMode) router.navigate('/words/review');
      return;
    }
    // Through the Economy tab, which asks for the PIN first when it is locked.
    if (opensAssetCheck(request.content.data)) {
      if (!lock.gameMode) router.navigate({ pathname: '/economy', params: { check: request.identifier } });
      return;
    }
    const month = monthFromNotificationData(request.content.data);
    const edit = lock.gameMode ? null : editFromNotificationData(request.content.data);
    // `tap` makes a second tap for the same month re-apply it after the user browsed away.
    router.navigate(month ? { pathname: '/', params: { month, tap: request.identifier, ...edit } } : '/');
  }, [ready, lockReady, isAuthenticated, lastNotification, lock.gameMode]);

  // Runs after the guards let the tabs back in; navigating from the PIN screen itself could
  // land before that render, when the tabs are still not a route the stack accepts.
  const wasGameModeRef = useRef(lock.gameMode);
  useEffect(() => {
    if (wasGameModeRef.current && !lock.gameMode && isAuthenticated) {
      if (router.canDismiss()) router.dismissAll();
      router.replace('/');
    }
    wasGameModeRef.current = lock.gameMode;
  }, [lock.gameMode, isAuthenticated]);

  // While the stored token is being restored, render nothing — the animated
  // splash overlay covers the screen until `ready` flips.
  if (!ready || !lockReady) {
    return (
      <View className="flex-1 items-center justify-center bg-surface">
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={isAuthenticated && !lock.gameMode}>
        <Stack.Screen name="(app)" />
        {/* Write flows live at the root, as siblings of the tab group, so they can
            cover the tabs. Each screen draws its own header via <FormScreen>, which
            is why headerShown stays false. */}
        <Stack.Screen name="payment-form" options={{ presentation: 'modal' }} />
        <Stack.Screen name="occurrence-edit" options={{ presentation: 'modal' }} />
        <Stack.Screen name="payment/[id]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="recurring/[id]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="asset-form" options={{ presentation: 'modal' }} />
        <Stack.Screen name="asset-check" options={{ presentation: 'modal' }} />
        <Stack.Screen name="asset/[id]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="manual-gold" options={{ presentation: 'modal' }} />
        <Stack.Screen name="event/[id]" />
        <Stack.Screen name="event-expense" options={{ presentation: 'modal' }} />
        <Stack.Screen name="words/index" />
        <Stack.Screen name="words/[id]" />
        <Stack.Screen name="words/review" />
        <Stack.Screen name="words/race" />
      </Stack.Protected>
      <Stack.Protected guard={isAuthenticated}>
        <Stack.Screen name="games/index" />
        <Stack.Screen name="games/imposter" />
        <Stack.Screen name="games/word" />
        <Stack.Screen name="games/wolf" />
        <Stack.Screen name="games/potato" />
        <Stack.Screen name="games/who" />
        <Stack.Screen name="games/scale" />
        <Stack.Screen name="games/clue" />
        <Stack.Screen name="games/plane" />
        <Stack.Screen name="games/tower" />
        <Stack.Screen name="games/secret" />
        <Stack.Screen name="games/bills" />
      </Stack.Protected>
      <Stack.Protected guard={isAuthenticated && lock.gameMode}>
        <Stack.Screen name="app-lock" />
      </Stack.Protected>
      <Stack.Protected guard={!isAuthenticated}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
    </Stack>
  );
}

// The saved language (and theme) has to be read before the provider mounts: LanguageProvider takes
// its language as an initial value, so hydrating afterwards would flash the default
// language first. Turkish is the fallback — the app shipped Turkish-only until now.
function LanguageGate({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<Lang | null>(null);
  // A font that fails to load leaves the system font, which is no reason to block the app.
  const [fontsLoaded, fontError] = useFonts(APP_FONTS);

  useEffect(() => {
    // The saved theme is applied in the same wait, so a dark choice never flashes light.
    Promise.all([getStoredLanguage(), getStoredTheme()]).then(([stored, theme]) => {
      applyTheme(theme);
      setLang(stored ?? 'tr');
    });
  }, []);

  if (!lang || (!fontsLoaded && !fontError)) return <View className="flex-1 bg-surface" />;

  return (
    <LanguageProvider initialLang={lang} onLangChange={setStoredLanguage}>
      {children}
    </LanguageProvider>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  // Above every scrolling page, so that a swipe that has started is not taken over by the scroll.
  return (
    <GestureHandlerRootView>
      <AuthProvider>
        <LanguageGate>
          <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
            <AnimatedSplashOverlay />
            <AppLockProvider>
              <RootNavigator />
            </AppLockProvider>
          </ThemeProvider>
        </LanguageGate>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
