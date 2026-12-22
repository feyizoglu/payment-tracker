import { router, useIsFocused, useNavigation } from "expo-router";
import { usePreventRemove } from "expo-router/react-navigation";
import { useEffect } from "react";
import { Alert, BackHandler, Platform } from "react-native";

import { useLang, type Translations } from "@ptracker/shared/i18n";
import { useAppLock } from "@/lib/app-lock-context";
import { isGameDialogOpen, setGameDialogOpen } from "@/lib/game-dialog";

// Leaves a game screen the way its header back does. In game mode the games list is the root,
// so with no history it goes there instead of to Payments.
export function leaveGameScreen(gameMode: boolean) {
  if (router.canGoBack()) router.back();
  else router.replace(gameMode ? "/games" : "/");
}

// Leaving a game in progress throws it away: ask first. The game clocks stand still while it asks.
export function askToLeave(t: Translations, onLeave: () => void) {
  // A second back press before the first question takes focus would stack a second one, and
  // closing the first would start the clocks under it.
  if (isGameDialogOpen()) return;
  const close = () => setGameDialogOpen(false);
  setGameDialogOpen(true);
  Alert.alert(
    t.gameLeaveTitle,
    t.gameLeaveBody,
    [
      { text: t.cancel, style: "cancel", onPress: close },
      {
        text: t.gameLeaveConfirm,
        style: "destructive",
        // Leave first: closing first would start the clocks for the frames before the screen goes.
        onPress: () => {
          try {
            onLeave();
          } finally {
            close();
          }
        },
      },
    ],
    { cancelable: true, onDismiss: close }
  );
}

// The iOS guard holds every removal of the screen, the app's own ones too: a tapped reminder, the
// end of game mode, a back that has already asked. Only the swipe is a pop that names its screen.
const isSwipe = (action: { type: string; source?: string }) => action.type === "POP" && action.source !== undefined;

// While `active`, Android's back button and back gesture ask before leaving the game. Only while
// this screen is on top: the game-mode PIN screen over it keeps its back. A screen that blocks
// back outright in a phase passes `active` false there, so the two never compete.
// iOS has no back button, and its edge swipe goes past BackHandler: there the swipe asks while
// `active`, and while `blocked` it only calls `onBlocked`.
export function useConfirmLeave(active: boolean, blocked = false, onBlocked?: () => void) {
  const { t } = useLang();
  const { lock } = useAppLock();
  const focused = useIsFocused();
  const gameMode = lock.gameMode;
  const navigation = useNavigation();

  usePreventRemove(Platform.OS === "ios" && focused && (active || blocked), ({ data }) => {
    const leave = () => navigation.dispatch(data.action);
    if (!isSwipe(data.action)) leave();
    else if (active) askToLeave(t, leave);
    else onBlocked?.();
  });

  // A question left open when the game screen goes away would keep every game clock still.
  useEffect(() => () => setGameDialogOpen(false), []);

  useEffect(() => {
    if (!active || !focused) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      askToLeave(t, () => leaveGameScreen(gameMode));
      return true;
    });
    return () => sub.remove();
  }, [active, focused, t, gameMode]);
}
