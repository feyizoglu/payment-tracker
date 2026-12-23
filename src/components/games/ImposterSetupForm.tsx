"use client";

import { useState } from "react";
import { useLang } from "@/lib/i18n";
import { SETUP_ERROR_KEYS, setupSummary, validateSetup, type ImposterSetup } from "@/lib/imposter";
import SetupPlayersStep from "./SetupPlayersStep";
import SetupRulesStep from "./SetupRulesStep";
import { action, panel, screen } from "./styles";

// The whole setup on one screen: the players, and the rules in one line that opens.
export default function ImposterSetupForm({
  value,
  onChange,
  onStart,
}: {
  value: ImposterSetup;
  onChange: (next: ImposterSetup) => void;
  onStart: () => void;
}) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const errors = validateSetup(value);

  return (
    <div className={screen}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[22px] font-bold leading-7 text-gray-900">{t.imposterPlayers}</h2>
        <span className="text-[15px] text-gray-500">{t.imposterPlayerCount.replace("{n}", String(value.players.length))}</span>
      </div>
      <SetupPlayersStep value={value} onChange={onChange} />

      <div className={`${panel} px-4`}>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex min-h-[52px] w-full items-center gap-3 py-2 text-left text-[15px]"
        >
          <span className="flex-1 leading-[21px] text-gray-900">{setupSummary(value, t)}</span>
          <span className="font-semibold text-[#93C5FD]">{open ? t.close : t.imposterChange}</span>
        </button>
        {open && (
          <div className="pb-4 pt-2">
            <SetupRulesStep value={value} onChange={onChange} />
          </div>
        )}
      </div>

      {errors.length > 0 && (
        <ul role="alert" className="space-y-1 text-[15px] text-[#FCD34D]">
          {errors.map((e) => (
            <li key={e}>{t[SETUP_ERROR_KEYS[e]]}</li>
          ))}
        </ul>
      )}

      <button type="button" disabled={errors.length > 0} onClick={onStart} className={`${action.primary} mt-auto`}>
        {t.imposterStart}
      </button>
    </div>
  );
}
