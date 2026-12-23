export interface Option {
  value: string;
  label: string;
}

const ON = { blue: "border-blue-600 bg-blue-600 text-white", green: "border-green-700 bg-green-700 text-white" };

export default function Pills({
  options,
  value,
  onChange,
  tone = "blue",
}: {
  options: Option[];
  value: string | null;
  onChange: (value: string) => void;
  tone?: keyof typeof ON;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`h-11 rounded-full border px-4 text-sm font-medium transition ${
            value === o.value ? ON[tone] : "border-gray-300 bg-surface text-gray-700 hover:bg-gray-50"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
