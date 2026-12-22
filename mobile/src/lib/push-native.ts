import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import type { PushDeps } from "./push";

const CHANNEL_ID = "default";

// Show reminders that arrive while the app is open, too.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function getNativePushToken(): Promise<string> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
  return data;
}

export function nativePushDeps(post: PushDeps["post"]): PushDeps {
  return {
    isDevice: Device.isDevice,
    platform: Platform.OS === "ios" ? "ios" : "android",
    ensureChannel: async () => {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: "Ödeme hatırlatmaları",
        importance: Notifications.AndroidImportance.HIGH,
      });
    },
    getPermission: async () => {
      const p = await Notifications.getPermissionsAsync();
      return { granted: p.granted, canAskAgain: p.canAskAgain };
    },
    requestPermission: async () => {
      const p = await Notifications.requestPermissionsAsync();
      return { granted: p.granted };
    },
    getPushToken: getNativePushToken,
    post,
  };
}
