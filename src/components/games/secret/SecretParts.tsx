"use client";

import type { CSSProperties } from "react";
import { useLang } from "@/lib/i18n";
import { fillTemplate } from "@/lib/word-game";
import {
  SECRET_COLORS,
  SECRET_KEY_ROWS,
  secretCanReveal,
  secretLines,
  secretTriesUsed,
  type SecretMark,
  type SecretRound,
  type SecretSlot,
} from "@/lib/secret-word";
import { action } from "../styles";

const c = SECRET_COLORS;

function slotStyle(mark: SecretSlot["mark"]): CSSProperties {
  switch (mark) {
    case "hit":
      return { backgroundColor: c.hit, color: c.onHit, borderRadius: 9999 };
    case "near":
      return { color: c.ink, borderBottom: `4px solid ${c.near}` };
    case "miss":
      return { color: c.miss, textDecoration: "line-through", textDecorationThickness: 2 };
    case "typed":
      return { color: c.ink };
    case "empty":
      return { borderBottom: `2px solid ${c.slot}` };
  }
}

/** One letter on the page; `size` is the slot's side in pixels. */
export function SecretLetter({ slot, size = 42 }: { slot: SecretSlot; size?: number }) {
  return (
    <span
      data-mark={slot.mark}
      className="flex items-center justify-center font-bold"
      style={{ width: size, height: size, fontSize: size * 0.55, ...slotStyle(slot.mark) }}>
      {slot.letter}
    </span>
  );
}

export function SecretBoard({ round }: { round: SecretRound }) {
  return (
    <div className="flex flex-1 flex-col rounded-2xl px-3 py-2" style={{ backgroundColor: c.paper }}>
      {secretLines(round).map((line, i) => (
        <div key={i} className="flex min-h-[52px] flex-1 items-center justify-center gap-3 border-b last:border-b-0" style={{ borderColor: c.line }}>
          {line.map((slot, j) => (
            <SecretLetter key={j} slot={slot} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function SecretLegend() {
  const { t } = useLang();
  const item = (mark: SecretMark, label: string) => (
    <span className="flex items-center gap-1.5">
      <SecretLetter slot={{ letter: "A", mark }} size={22} />
      {label}
    </span>
  );
  return (
    <div className="flex justify-center gap-[18px] text-sm text-gray-700">
      {item("hit", t.secretLegendHit)}
      {item("near", t.secretLegendNear)}
      {item("miss", t.secretLegendMiss)}
    </div>
  );
}

export function SecretReveal({ round, onReveal }: { round: SecretRound; onReveal: () => void }) {
  const { t } = useLang();
  return (
    <div className="text-center">
      <button
        type="button"
        disabled={!secretCanReveal(round)}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onReveal}
        className="min-h-11 rounded-xl border border-[#6B7280] px-4 text-[15px] font-semibold text-indigo-300 disabled:opacity-40">
        {t.secretReveal}
      </button>
    </div>
  );
}

function keyStyle(mark: SecretMark | undefined): CSSProperties {
  const base: CSSProperties = { backgroundColor: c.key, color: c.ink };
  if (mark === "hit") return { ...base, backgroundColor: c.hit, color: c.onHit };
  if (mark === "near") return { ...base, boxShadow: `inset 0 -4px 0 ${c.near}` };
  if (mark === "miss") return { backgroundColor: c.keyMiss, color: c.miss };
  return base;
}

export function SecretKeyboard({
  round,
  marks,
  onKey,
}: {
  round: SecretRound;
  marks: Record<string, SecretMark>;
  onKey: (key: string) => void;
}) {
  const { t } = useLang();
  const rows = SECRET_KEY_ROWS[round.lang];
  const key = "flex h-[50px] items-center justify-center rounded-[7px] text-[17px] font-semibold";
  // A clicked key must not keep the focus, or the physical Space and Enter would press it again.
  const keep = (e: { preventDefault: () => void }) => e.preventDefault();
  return (
    <div className="touch-manipulation space-y-1.5">
      {rows.map((row, i) => (
        <div key={i} className="flex gap-1">
          {i === rows.length - 1 && (
            <button type="button" aria-label={t.secretEnter} onMouseDown={keep} onClick={() => onKey("Enter")} className={`${key} flex-[1.6]`} style={keyStyle(undefined)}>
              {t.secretEnterKey}
            </button>
          )}
          {row.map((letter) => (
            <button type="button" key={letter} onMouseDown={keep} onClick={() => onKey(letter)} className={`${key} min-w-0 flex-1`} style={keyStyle(marks[letter])}>
              {letter}
            </button>
          ))}
          {i === rows.length - 1 && (
            <button type="button" aria-label={t.secretDelete} onMouseDown={keep} onClick={() => onKey("Backspace")} className={`${key} flex-[1.6]`} style={keyStyle(undefined)}>
              {t.secretDeleteKey}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

export function SecretResult({
  round,
  streak,
  best,
  newBest,
  onNext,
  onBack,
}: {
  round: SecretRound;
  streak: number;
  best: number;
  newBest: boolean;
  onNext: () => void;
  /** Runs before the link is followed; it may cancel it. */
  onBack: (e: { preventDefault: () => void }) => void;
}) {
  const { t } = useLang();
  const won = round.phase === "won";
  return (
    <div className="flex flex-col gap-2 text-center text-gray-900">
      <p role="status" className="text-[19px] font-semibold leading-[26px]">
        {won ? fillTemplate(t.secretWon, { n: String(secretTriesUsed(round)) }) : fillTemplate(t.secretLost, { word: round.card.word })}
      </p>
      {won && <p className="text-[15px] text-gray-700">{fillTemplate(t.secretStreak, { n: String(streak) })}</p>}
      {newBest ? (
        <p className="font-semibold text-indigo-300">{t.soloNewBest}</p>
      ) : (
        <p className="text-[15px] text-gray-500">{fillTemplate(t.soloBest, { n: String(best) })}</p>
      )}
      <button type="button" onClick={onNext} className={`${action.primary} mt-2`}>
        {won ? t.secretNext : t.soloAgain}
      </button>
      <a href="/games" onClick={onBack} className={`${action.quiet} flex items-center justify-center`}>
        {t.soloBackToGames}
      </a>
    </div>
  );
}
