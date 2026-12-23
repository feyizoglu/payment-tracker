export default function UndoToast({ text, undoLabel, onUndo }: { text: string; undoLabel: string; onUndo: () => void }) {
  return (
    <div
      role="status"
      className="fixed bottom-6 left-1/2 z-40 flex min-h-[52px] max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-xl bg-[#111827] pl-[18px] pr-1.5 text-[15px] text-white shadow-lg"
    >
      <span className="truncate">{text}</span>
      <button type="button" onClick={onUndo} className="h-11 shrink-0 px-3 font-semibold text-[#93C5FD]">
        {undoLabel}
      </button>
    </div>
  );
}
