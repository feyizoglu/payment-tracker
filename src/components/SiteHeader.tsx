"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { Languages, ShieldCheck } from "lucide-react";
import AppNav, { type AppSection } from "@/components/AppNav";
import DeleteAccountMenuItem from "@/components/DeleteAccountMenuItem";
import PushToggle from "@/components/PushToggle";
import SignOutMenuItem from "@/components/SignOutMenuItem";
import ThemePicker from "@/components/ThemePicker";
import PinMenuItem from "@/components/lock/PinMenuItem";
import { useLang } from "@/lib/i18n";

const MENU_ID = "account-menu";

export default function SiteHeader({ active, onTeams }: { active: AppSection; onTeams?: () => void }) {
  const { data: session } = useSession();
  const { lang, setLang, t } = useLang();
  const [headerMenu, setHeaderMenu] = useState<"nav" | "user" | null>(null);
  const open = headerMenu === "user";
  const user = session?.user;

  return (
    <header className="sticky top-0 z-40 border-b border-gray-200 bg-surface">
      <div className="mx-auto flex h-[60px] max-w-[1120px] items-center justify-between px-4 sm:px-6">
        <AppNav
          active={active}
          open={headerMenu === "nav"}
          onOpenChange={(next) => setHeaderMenu(next ? "nav" : null)}
          onTeams={onTeams}
        />
        <div className="flex items-center gap-2">
          {onTeams ? (
            <button
              type="button"
              onClick={onTeams}
              className="hidden h-11 items-center rounded-[10px] px-3 text-[15px] font-medium text-gray-600 transition hover:bg-gray-100 lg:flex"
            >
              {t.teams}
            </button>
          ) : null}
          {open ? <div aria-hidden="true" className="fixed inset-0 z-30" onClick={() => setHeaderMenu(null)} /> : null}
          <div className="relative">
            <button
              type="button"
              aria-label={t.accountMenu}
              aria-expanded={open}
              aria-controls={MENU_ID}
              onClick={() => setHeaderMenu((m) => (m === "user" ? null : "user"))}
              className="relative z-50 flex h-11 w-11 items-center justify-center"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-sm font-semibold text-white">
                {(user?.name ?? user?.email ?? "U")[0]?.toUpperCase()}
              </span>
            </button>
            <div
              id={MENU_ID}
              hidden={!open}
              className="absolute right-0 top-full z-50 mt-1 max-h-[calc(100dvh-68px)] w-72 overflow-y-auto overscroll-contain rounded-[14px] border border-gray-200 bg-surface shadow-lg"
            >
              {open ? (
                <>
                  <div className="border-b border-gray-200 px-3 py-2.5">
                    <p className="truncate text-sm font-semibold text-gray-900">{user?.name}</p>
                    <p className="truncate text-[13px] text-gray-600">{user?.email}</p>
                  </div>
                  <ThemePicker />
                  <button
                    type="button"
                    onClick={() => setLang(lang === "en" ? "tr" : "en")}
                    className="flex min-h-11 w-full items-center gap-2 border-b border-gray-200 px-3 text-sm text-gray-700 transition hover:bg-gray-50"
                  >
                    <Languages className="h-4 w-4 shrink-0" />
                    <span className="flex-1 text-left">{t.language}</span>
                    <span className="font-semibold text-gray-900">{lang === "en" ? "English" : "Türkçe"}</span>
                  </button>
                </>
              ) : null}
              {/* Stays mounted while the menu is closed: it renews the saved subscription on every page load. */}
              <PushToggle />
              {open ? (
                <>
                  <PinMenuItem />
                  <Link
                    href={`/privacy#${lang}`}
                    className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 transition hover:bg-gray-50"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {t.privacyPolicy}
                  </Link>
                  <SignOutMenuItem />
                  <DeleteAccountMenuItem />
                </>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
