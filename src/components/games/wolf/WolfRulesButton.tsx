"use client";

import { useLang } from "@/lib/i18n";

// Opens the This game screen during play. It takes the text colour of the screen it is on.
export default function WolfRulesButton({ onClick }: { onClick: () => void }) {
  const { t } = useLang();
  return (
    <div className="flex justify-end">
      <button
        type="button"
        onClick={onClick}
        className="min-h-11 rounded-xl px-3 text-[15px] font-semibold underline"
      >
        {t.wolfRules}
      </button>
    </div>
  );
}
