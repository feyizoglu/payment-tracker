import type { ReactNode } from "react";

// `label` names the group; an option drawn as an icon needs its own `name`.
export default function Segmented({
  label,
  options,
  value,
  onChange,
  fill = false,
}: {
  label: string;
  options: { value: string; content: ReactNode; name?: string }[];
  value: string;
  onChange: (value: string) => void;
  fill?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-xl bg-gray-200 p-[3px]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-label={o.name}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`flex h-10 items-center justify-center rounded-[10px] text-[15px] font-semibold transition ${
            fill ? "flex-1 px-2" : "min-w-11 px-3"
          } ${value === o.value ? "bg-surface text-gray-900" : "text-gray-600 hover:text-gray-900"}`}
        >
          {o.content}
        </button>
      ))}
    </div>
  );
}
