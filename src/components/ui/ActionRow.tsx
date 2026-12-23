export default function ActionRow({
  title,
  hint,
  danger = false,
  onClick,
}: {
  title: string;
  hint?: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[52px] w-full flex-col justify-center gap-0.5 border-t border-gray-200 py-2 text-left transition hover:opacity-70"
    >
      <span className={`text-base font-medium ${danger ? "text-late" : "text-gray-900"}`}>{title}</span>
      {hint ? <span className="text-[13px] text-gray-600">{hint}</span> : null}
    </button>
  );
}
