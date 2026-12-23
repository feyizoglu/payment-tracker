"use client";

import { useEffect, useLayoutEffect, type ReactNode } from "react";
import { LanguageProvider, useLang, type Lang } from "@/lib/i18n";

export const LANG_KEY = "lang";

function storeLang(lang: Lang) {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // Without storage the choice lasts until the next page load.
  }
}

// The server renders English, so the saved choice is applied right after hydration, before paint.
function RestoreLang() {
  const { lang, setLang } = useLang();
  useLayoutEffect(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved === "tr" || saved === "en") setLang(saved);
    } catch {
      // Same as nothing saved.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on load
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return null;
}

export default function WebLanguageProvider({ children }: { children?: ReactNode }) {
  return (
    <LanguageProvider onLangChange={storeLang}>
      <RestoreLang />
      {children}
    </LanguageProvider>
  );
}
