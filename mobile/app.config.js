const { withAndroidManifest } = require("expo/config-plugins");

// Android hides other apps from this one unless they are named here. The list follows shared/banks.ts.
const BANK_APPS = [
  "com.enparabank.retail",
  "com.finansbank.mobile.cepsube",
  "com.garanti.cepsubesi",
  "com.pozitron.iscep",
  "com.teb",
  "com.ykb.android",
  "com.ziraat.ziraatmobil",
];

const withBankApps = (config) =>
  withAndroidManifest(config, (mod) => {
    const { manifest } = mod.modResults;
    const [queries = {}, ...others] = manifest.queries ?? [];
    const packages = BANK_APPS.map((name) => ({ $: { "android:name": name } }));
    manifest.queries = [{ ...queries, package: [...(queries.package ?? []), ...packages] }, ...others];
    return mod;
  });

const GOOGLE_SIGN_IN = "@react-native-google-signin/google-signin";

// iOS returns from Google's sign-in page through a URL scheme: the iOS client id reversed.
function googleSignInPlugin() {
  const clientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  if (!clientId) {
    // Without the scheme the app crashes when sign-in is tapped, so stop the build instead.
    if (process.env.EAS_BUILD_PLATFORM === "ios") {
      throw new Error("EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID is not set for this iOS build");
    }
    return GOOGLE_SIGN_IN;
  }
  return [GOOGLE_SIGN_IN, { iosUrlScheme: clientId.split(".").reverse().join(".") }];
}

// google-services.json is kept out of this public repo. EAS builds get it from the
// GOOGLE_SERVICES_JSON file variable; local builds read ./google-services.json.
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? "./google-services.json",
  },
  plugins: [...config.plugins.map((plugin) => (plugin === GOOGLE_SIGN_IN ? googleSignInPlugin() : plugin)), withBankApps],
});
