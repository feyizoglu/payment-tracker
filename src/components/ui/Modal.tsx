"use client";

import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import { useFocusTrap } from "@/lib/focus-trap";
import { useLang } from "@/lib/i18n";

// `locked` keeps it open while a request is running, so its answer is not lost.
export default function Modal({
  title,
  subtitle,
  locked = false,
  wide = false,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  locked?: boolean;
  wide?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useLang();
  const { ref, before, after } = useFocusTrap();
  const close = () => {
    if (!locked) onClose();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.isComposing && !e.defaultPrevented && !locked) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [locked, onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div aria-hidden="true" className="absolute inset-0 bg-gray-950/45" onClick={close} />
      <span tabIndex={0} aria-hidden="true" onFocus={before} />
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative flex outline-none max-h-[92dvh] w-full flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-[20px] bg-surface p-5 sm:rounded-2xl sm:p-6 ${
          wide ? "sm:max-w-xl" : "sm:max-w-[440px]"
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h2 className="break-words text-xl font-semibold text-gray-900">{title}</h2>
            {subtitle ? <p className="text-sm text-gray-600">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={close}
            aria-label={t.close}
            className="-mr-2.5 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-gray-600 transition hover:bg-gray-100"
          >
            <X className="h-[22px] w-[22px]" />
          </button>
        </div>
        {children}
      </div>
      <span tabIndex={0} aria-hidden="true" onFocus={after} />
    </div>
  );
}
