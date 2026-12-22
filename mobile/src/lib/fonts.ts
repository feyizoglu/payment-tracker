import Geist_400Regular from "@expo-google-fonts/geist/400Regular/Geist_400Regular.ttf";
import Geist_500Medium from "@expo-google-fonts/geist/500Medium/Geist_500Medium.ttf";
import Geist_600SemiBold from "@expo-google-fonts/geist/600SemiBold/Geist_600SemiBold.ttf";
import Geist_700Bold from "@expo-google-fonts/geist/700Bold/Geist_700Bold.ttf";

// Loaded at run time, not embedded, so the font also reaches installed apps in an update.
// tailwind.config.js maps the font-* classes to these names.
export const APP_FONTS = {
  "Geist-Regular": Geist_400Regular,
  "Geist-Medium": Geist_500Medium,
  "Geist-SemiBold": Geist_600SemiBold,
  "Geist-Bold": Geist_700Bold,
};
