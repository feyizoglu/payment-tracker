import { androidStoreUrl, iosBankUrl, type Bank } from "@ptracker/shared/banks";
import { requireOptionalNativeModule } from "expo";
import { Linking, Platform } from "react-native";

/** Opens the bank's app, or its page in the store. */
export async function openBank(bank: Bank): Promise<void> {
  if (Platform.OS === "ios") return Linking.openURL(iosBankUrl(bank));
  // Missing in an app installed before this module was added.
  const launcher = requireOptionalNativeModule<{ openApplication(packageName: string): void }>("ExpoIntentLauncher");
  try {
    if (launcher) return launcher.openApplication(bank.android);
  } catch {
    // Not installed.
  }
  return Linking.openURL(androidStoreUrl(bank));
}
