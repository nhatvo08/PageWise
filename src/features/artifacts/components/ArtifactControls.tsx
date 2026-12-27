"use client";

import type { ComponentProps, ReactNode } from "react";
import { Redo2, Undo2 } from "lucide-react";

export const fieldStyle = "min-w-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-2 py-1 text-xs focus:border-[var(--accent)] focus:outline-none";

export function ToolRow({ children }: { children: ReactNode }) {
  return <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2 py-1.5 text-xs">
    {children}
  </div>;
}

export function Tool({ title, children, ...props }: ComponentProps<"button"> & { title: string }) {
  return <button type="button" aria-label={title} title={title}
    className="inline-flex min-h-7 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] disabled:cursor-default disabled:opacity-35 aria-pressed:bg-[var(--accent-soft)] aria-pressed:text-[var(--accent)] [&_svg]:size-3.5"
    {...props}>{children}</button>;
}

export function UndoRedoQuickTools({
  vi,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}: {
  vi: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}) {
  return (
    <>
      <Tool title={vi ? "Hoàn tác (Ctrl+Z)" : "Undo (Ctrl+Z)"} disabled={!canUndo} onClick={onUndo}>
        <Undo2 />
      </Tool>
      <Tool title={vi ? "Làm lại (Ctrl+Y)" : "Redo (Ctrl+Y)"} disabled={!canRedo} onClick={onRedo}>
        <Redo2 />
      </Tool>
    </>
  );
}
