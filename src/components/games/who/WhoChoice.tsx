"use client";

import { choice, choiceLabel, choices } from "../styles";

// One setting picked from a few options, the current one pressed.
export default function WhoChoice<T extends string | number>({
  label,
  hint,
  options,
  value,
  onPick,
}: {
  label: string;
  hint?: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onPick: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="space-y-2">
      <h3 className={choiceLabel}>{label}</h3>
      <div className={choices}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={o.value === value}
            className={choice(o.value === value)}
            onClick={() => onPick(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
      {hint && <p className="text-[13px] leading-[18px] text-gray-500">{hint}</p>}
    </div>
  );
}
