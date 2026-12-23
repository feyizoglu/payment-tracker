"use client";

import { useLang } from "@/lib/i18n";
import { ROLE_DESC_KEYS, ROLE_NAME_KEYS, rolesInPlay, type WolfSetup } from "@/lib/wolf-game";
import { action, choiceLabel, screen } from "../styles";

// What this game holds, never who holds it. Before every deal it has Deal the cards (and Back
// to the setup); opened from a Rules button during play it only closes.
export default function WolfThisGame({
  setup,
  onDeal,
  onBack,
  onClose,
}: {
  setup: WolfSetup;
  onDeal?: () => void;
  onBack?: () => void;
  onClose?: () => void;
}) {
  const { t } = useLang();

  return (
    <div className={screen}>
      <h2 className="text-[22px] font-bold leading-7 text-gray-900">{t.wolfThisGame}</h2>
      <ul className="space-y-2">
        {rolesInPlay(setup).map(({ role, count }) => (
          <li key={role} className="rounded-[14px] bg-gray-100 p-3">
            <p className="font-semibold text-gray-900">
              {t[ROLE_NAME_KEYS[role]]} ×{count}
            </p>
            <p className="text-sm text-gray-500">{t[ROLE_DESC_KEYS[role]]}</p>
          </li>
        ))}
      </ul>
      <section className="space-y-1">
        <h3 className={choiceLabel}>{t.wolfHowEnds}</h3>
        <p className="text-gray-900">{t.wolfVillageWinsRule}</p>
        <p className="text-gray-900">{t.wolfWolvesWinRule}</p>
      </section>
      <p className="text-sm text-gray-500">{setup.night === "pass" ? t.wolfPassNote : t.wolfNarratorNote}</p>
      <p className="text-sm text-gray-500">{t.wolfSilent}</p>
      <div className="flex gap-3">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className={`${action.outline} flex-1`}
          >
            {t.back}
          </button>
        )}
        {onDeal && (
          <button type="button" onClick={onDeal} className={`${action.primary} flex-1`}>
            {t.wolfDeal}
          </button>
        )}
        {onClose && (
          <button type="button" onClick={onClose} className={`${action.primary} flex-1`}>
            {t.wolfClose}
          </button>
        )}
      </div>
    </div>
  );
}
