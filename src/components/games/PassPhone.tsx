"use client";

import type { ReactNode } from "react";
import { useLang } from "@/lib/i18n";
import { action, screen } from "./styles";

// The hand-over screen of the secret vote: the ballot only appears after the named player
// presses the button. It sits on that player's colour, so it sets no themed colours.
export default function PassPhone({
  name,
  revealed,
  revealLabel,
  onReveal,
  children,
}: {
  name: string;
  revealed: boolean;
  revealLabel: string;
  onReveal: () => void;
  children: ReactNode;
}) {
  const { t } = useLang();
  if (revealed) return <div className={`${screen} text-center`}>{children}</div>;
  return (
    <div className={`${screen} text-center`}>
      <div className="my-auto">
        <p className="break-words text-[32px] font-bold leading-10">{t.imposterPassTo.replace("{name}", () => name)}</p>
        <p className="mt-2 text-[15px]">{t.imposterPassHint}</p>
      </div>
      <button type="button" onClick={onReveal} className={action.dark}>
        {revealLabel}
      </button>
    </div>
  );
}
