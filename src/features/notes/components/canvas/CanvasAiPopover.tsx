"use client";

import { useMemo, useState } from "react";
import {
  Sparkles,
  GitBranch,
  Layers,
  GraduationCap,
  Loader2,
  X,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { JsonCanvasNode, NoteItem } from "@/contracts";
import { runCanvasAiApi } from "../../api";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import type { CanvasAiAction } from "../../schemas";

interface CanvasAiPopoverProps {
  open: boolean;
  canvasTitle: string;
  selectedNodes: JsonCanvasNode[];
  noteMap: Map<string, NoteItem>;
  documents: VaultDocSummary[];
  onClose: () => void;
  onSynthesizeResult: (payload: {
    title: string;
    markdown: string;
    edgeLabel: string;
  }) => void;
  onExpandResult: (
    branches: Array<{
      title: string;
      markdown: string;
      edgeLabel?: string;
      color?: string;
    }>
  ) => void;
}

export function CanvasAiPopover({
  open,
  canvasTitle,
  selectedNodes,
  noteMap,
  documents,
  onClose,
  onSynthesizeResult,
  onExpandResult,
}: CanvasAiPopoverProps) {
  const { t, locale } = useApp();
  const [focusPrompt, setFocusPrompt] = useState("");
  const [runningAction, setRunningAction] = useState<CanvasAiAction | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const inferredDocId = useMemo(() => {
    for (const n of selectedNodes) {
      if (n.pwDocId) return n.pwDocId;
      if (n.pwNoteId) {
        const linked = noteMap.get(n.pwNoteId);
        if (linked?.documentId) return linked.documentId;
      }
    }
    return documents[0]?.id ?? "";
  }, [selectedNodes, noteMap, documents]);

  const [targetDocId, setTargetDocId] = useState("");
  const activeDocId = targetDocId || inferredDocId;

  if (!open || selectedNodes.length === 0) return null;

  const buildCardsPayload = () =>
    selectedNodes.slice(0, 20).map((n) => {
      const linked = n.pwNoteId ? noteMap.get(n.pwNoteId) : undefined;
      return {
        id: n.id,
        type: n.type,
        title: (linked?.title || n.label || n.file || "").slice(0, 300),
        content: (linked?.content || n.text || "").slice(0, 20000),
        noteId: n.pwNoteId ?? null,
        documentId: n.pwDocId ?? linked?.documentId ?? null,
      };
    });

  const handleRun = async (action: CanvasAiAction) => {
    setError(null);
    setSuccessMsg(null);
    setRunningAction(action);
    try {
      const res = await runCanvasAiApi({
        action,
        canvasTitle: canvasTitle.slice(0, 200),
        cards: buildCardsPayload(),
        focusPrompt: focusPrompt.trim().slice(0, 400),
        targetDocumentId:
          action === "generate_flashcards" ? activeDocId || null : null,
        count: action === "generate_flashcards" ? 6 : 3,
        locale,
      });

      if (action === "synthesize" && res.markdown) {
        onSynthesizeResult({
          title: res.title || (locale === "vi" ? "Tổng hợp" : "Synthesis"),
          markdown: res.markdown,
          edgeLabel:
            res.edgeLabel || (locale === "vi" ? "tổng hợp" : "synthesizes"),
        });
        onClose();
      } else if (action === "expand" && res.branches?.length) {
        onExpandResult(res.branches);
        onClose();
      } else if (action === "generate_flashcards") {
        setSuccessMsg(
          `${t("canvasAiFlashcardsCreated")} (${res.count ?? 0})`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : t("canvasAiCreateCardsFailed")
      );
    } finally {
      setRunningAction(null);
    }
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute right-3 top-14 z-40 w-80 max-w-[calc(100%-1.5rem)] rounded-2xl border p-3 shadow-2xl space-y-2.5"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--accent)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex items-center gap-1.5 text-xs font-bold"
          style={{ color: "var(--accent)" }}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>
            {t("canvasAiMenu")} ({selectedNodes.length})
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <input
        value={focusPrompt}
        onChange={(e) => setFocusPrompt(e.target.value)}
        placeholder={t("canvasAiFocusPlaceholder")}
        className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      />

      <div className="space-y-1.5">
        <button
          type="button"
          disabled={runningAction !== null}
          onClick={() => void handleRun("synthesize")}
          className="flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-50"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {runningAction === "synthesize" ? (
            <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" style={{ color: "var(--accent)" }} />
          ) : (
            <Layers className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
          )}
          <div className="min-w-0">
            <div className="text-xs font-semibold">
              {t("canvasAiSynthesize")}
            </div>
            <div
              className="text-[11px] leading-snug"
              style={{ color: "var(--text-muted)" }}
            >
              {t("canvasAiSynthesizeDesc")}
            </div>
          </div>
        </button>

        <button
          type="button"
          disabled={runningAction !== null}
          onClick={() => void handleRun("expand")}
          className="flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-50"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {runningAction === "expand" ? (
            <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" style={{ color: "var(--accent)" }} />
          ) : (
            <GitBranch className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
          )}
          <div className="min-w-0">
            <div className="text-xs font-semibold">{t("canvasAiExpand")}</div>
            <div
              className="text-[11px] leading-snug"
              style={{ color: "var(--text-muted)" }}
            >
              {t("canvasAiExpandDesc")}
            </div>
          </div>
        </button>

        <div
          className="rounded-xl border p-2.5 space-y-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <button
            type="button"
            disabled={runningAction !== null || !activeDocId}
            onClick={() => void handleRun("generate_flashcards")}
            className="flex w-full items-start gap-2.5 text-left cursor-pointer disabled:opacity-45"
          >
            {runningAction === "generate_flashcards" ? (
              <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" style={{ color: "var(--accent)" }} />
            ) : (
              <GraduationCap className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold">
                {t("canvasAiFlashcards")}
              </div>
              <div
                className="text-[11px] leading-snug"
                style={{ color: "var(--text-muted)" }}
              >
                {t("canvasAiFlashcardsDesc")}
              </div>
            </div>
          </button>

          {documents.length > 0 ? (
            <div className="space-y-1">
              <label
                className="block text-[10px] font-medium"
                style={{ color: "var(--text-muted)" }}
              >
                {t("canvasAiTargetDoc")}
              </label>
              <select
                value={activeDocId}
                onChange={(e) => setTargetDocId(e.target.value)}
                className="w-full rounded-lg border px-2 py-1 text-[11px] outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>
              {t("canvasAiNoDocWarning")}
            </p>
          )}
        </div>
      </div>

      {error && (
        <div
          className="flex items-start gap-1.5 rounded-lg px-2.5 py-2 text-[11px]"
          style={{
            backgroundColor: "var(--danger-soft)",
            color: "var(--danger)",
          }}
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div
          className="flex items-start gap-1.5 rounded-lg px-2.5 py-2 text-[11px]"
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
    </div>
  );
}
