"use client";

import { useLang } from "@/lib/i18n";

export type Scope = "one" | "forward";

// Asked when an edit can also hold for the later ones: a day moved inside its month, or a new monthly amount.
// `withAmount`: the amount goes to the later ones too, not only the day.
export default function DayScope({
  value,
  recurring,
  withAmount,
  onChange,
}: {
  value: Scope;
  recurring: boolean;
  withAmount: boolean;
  onChange: (scope: Scope) => void;
}) {
  const { t } = useLang();
  const options: [Scope, string][] = [
    ["one", t.scopeThisOnly],
    ["forward", recurring ? t.scopeForwardRecurring : t.scopeForwardInstallment],
  ];
  return (
    <fieldset className="rounded-xl bg-gray-50 px-3.5 py-2.5">
      <legend className="float-left mb-1 w-full text-sm font-medium text-gray-700">{withAmount ? t.editScopeLabelAmount : t.editScopeLabel}</legend>
      {options.map(([scope, label]) => (
        <label key={scope} className="flex min-h-10 w-full cursor-pointer items-center gap-2.5 text-base text-gray-900">
          <input
            type="radio"
            name="dayScope"
            checked={value === scope}
            onChange={() => onChange(scope)}
            className="h-5 w-5 accent-blue-600"
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}
