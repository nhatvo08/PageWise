"use client";

import { RotateCcw } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { PendingDelete } from "../hooks/useUndoDelete";

interface UndoDeleteToastProps {
  pendingDelete: PendingDelete | null;
  onUndo: () => void;
  className?: string;
}

export function UndoDeleteToast({
  pendingDelete,
  onUndo,
  className = "absolute bottom-3 left-3 right-3 z-30",
}: UndoDeleteToastProps) {
  const { t } = useApp();
  if (!pendingDelete) return null;

  return (
    <div
      className={`${className} flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs shadow-lg`}
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      <span>
        {pendingDelete.kind === "note"
          ? t("deletedNoteToast")
          : t("deletedHighlightToast")}
      </span>
      <button
        type="button"
        onClick={onUndo}
        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold cursor-pointer"
        style={{
          backgroundColor: "var(--accent-soft)",
          color: "var(--accent)",
        }}
      >
        <RotateCcw className="h-3 w-3" />
        <span>{t("undoDelete")}</span>
      </button>
    </div>
  );
}
