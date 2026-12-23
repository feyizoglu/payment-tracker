"use client";

import { useLang } from "@/lib/i18n";
import { fillTemplate } from "@/lib/hot-potato";
import { action, screen } from "../styles";

// Render on the starter's colour. The task stays hidden until Start lights the fuse.
export default function PotatoReady({ name, onStart }: { name: string; onStart: () => void }) {
  const { t } = useLang();

  return (
    <div className={`${screen} text-center`}>
      <p className="mt-auto break-words text-[32px] font-bold leading-10">{fillTemplate(t.potatoStarts, { name })}</p>
      <p className="text-[15px] leading-[21px]">{t.potatoReadyHint}</p>
      <button
        type="button"
        onClick={onStart}
        className={`${action.dark} mt-auto`}
      >
        {t.potatoStart}
      </button>
    </div>
  );
}
