"use client";

import { AlertTriangle, ArrowUpRight, Sparkles, Undo2, X } from "lucide-react";
import type { TranslationKey } from "@/lib/i18n/translations";

export function MermaidStatusStrip(props: {
  t: (key: TranslationKey) => string;
  aiUndoCode: string | null;
  createdCanvas: { id: string; title: string } | null;
  statusMsg: string | null;
  actionError: string | null;
  hasChangeCode: boolean;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  const {
    t,
    aiUndoCode,
    createdCanvas,
    statusMsg,
    actionError,
    hasChangeCode,
    onUndo,
    onDismiss,
  } = props;

  if (!aiUndoCode && !createdCanvas && !statusMsg && !actionError) return null;

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px] shrink-0"
      style={{
        backgroundColor: actionError
          ? "var(--danger-soft)"
          : "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
        color: actionError ? "var(--danger)" : "var(--text-primary)",
      }}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        {actionError ? (
          <>
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{actionError}</span>
          </>
        ) : aiUndoCode ? (
          <>
            <Sparkles
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <span>{t("mapAiUpdated")}</span>
          </>
        ) : createdCanvas ? (
          <span>{t("mapCanvasCreated")}</span>
        ) : (
          <span>{statusMsg}</span>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {aiUndoCode && hasChangeCode && (
          <button
            type="button"
            onClick={onUndo}
            className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold cursor-pointer hover:opacity-85"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--accent)",
              color: "var(--accent)",
            }}
          >
            <Undo2 className="h-3 w-3" />
            <span>{t("mapUndo")}</span>
          </button>
        )}
        {createdCanvas && (
          <a
            href={`/notes?canvasId=${createdCanvas.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            <span>{t("mapOpenCanvas")}</span>
            <ArrowUpRight className="h-3 w-3" />
          </a>
        )}
        <button
          type="button"
          onClick={onDismiss}
          className="p-0.5 cursor-pointer opacity-60 hover:opacity-100"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
