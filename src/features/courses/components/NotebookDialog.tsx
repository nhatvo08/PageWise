"use client";
import { useApp } from "@/components/providers/AppProvider";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
export function NotebookDialog({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useApp();
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return createPortal(
    <dialog
      onSubmit={e=>e.stopPropagation()}
      ref={ref}
      onCancel={close}
      className="m-auto w-[min(36rem,96vw)] max-h-[85dvh] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5 text-sm text-[var(--text-primary)] shadow-xl backdrop:bg-black/40 [&_input:not([type=checkbox])]:rounded-lg [&_input:not([type=checkbox])]:border [&_input:not([type=checkbox])]:p-2 [&_textarea]:w-full [&_textarea]:rounded-lg [&_textarea]:border [&_textarea]:p-2 [&_select]:rounded-lg [&_select]:border [&_select]:p-2"
    >
      <header className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold">{title}</h2>
        <button aria-label={t("nbClosePanel")} onClick={close} className="px-2 text-xl">
          ×
        </button>
      </header>
      <div className="space-y-3">{children}</div>
    </dialog>,
    document.body,
  );
}
export const primary =
  "rounded-lg bg-[var(--accent)] px-3 py-2 font-semibold text-[var(--accent-foreground)] disabled:opacity-50 cursor-pointer";
export const soft = "rounded-lg bg-[var(--bg-secondary)] px-2 py-1.5 hover:text-[var(--accent)] disabled:opacity-50 cursor-pointer";
