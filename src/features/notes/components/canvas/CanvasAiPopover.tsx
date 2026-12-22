"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Sparkles,
  GitBranch,
  Layers,
  GraduationCap,
  Loader2,
  X,
  CheckCircle2,
  AlertCircle,
  Workflow,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { JsonCanvasNode, NoteItem } from "@/contracts";
import { runCanvasAiApi } from "../../api";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import type { CanvasAiAction } from "../../schemas";

export interface AiDiagramGeneratedPayload {
  diagramType: string;
  direction: "TB" | "LR";
  nodes: Array<{
    key: string;
    label: string;
    shape?: string;
    fill?: string;
    stroke?: string;
    tableRows?: string[];
  }>;
  edges: Array<{
    from: string;
    to: string;
    label?: string;
    dashed?: boolean;
    fromArrow?: string;
    toArrow?: string;
  }>;
}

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
  onDiagramResult?: (payload: AiDiagramGeneratedPayload) => void;
}

type DiagramKind =
  | "flowchart"
  | "architecture"
  | "uml"
  | "erd"
  | "mindmap"
  | "swimlane";

const DIAGRAM_KINDS: Array<{ id: DiagramKind; labelVi: string; labelEn: string }> = [
  { id: "flowchart", labelVi: "Flowchart", labelEn: "Flowchart" },
  { id: "architecture", labelVi: "Kiến trúc", labelEn: "Architecture" },
  { id: "uml", labelVi: "UML Class", labelEn: "UML Class" },
  { id: "erd", labelVi: "ERD / DB", labelEn: "ERD / DB" },
  { id: "mindmap", labelVi: "Mindmap", labelEn: "Mindmap" },
  { id: "swimlane", labelVi: "Swimlane", labelEn: "Swimlane" },
];

export function CanvasAiPopover({
  open,
  canvasTitle,
  selectedNodes,
  noteMap,
  documents,
  onClose,
  onSynthesizeResult,
  onExpandResult,
  onDiagramResult,
}: CanvasAiPopoverProps) {
  const { t, locale } = useApp();
  const [focusPrompt, setFocusPrompt] = useState("");
  const [diagramType, setDiagramType] = useState<DiagramKind>("flowchart");
  const [runningAction, setRunningAction] = useState<CanvasAiAction | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const selectionKey = selectedNodes.map((n) => n.id).join(",");

  useEffect(() => {
    setError(null);
    setSuccessMsg(null);
    if (!open && abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setRunningAction(null);
    }
  }, [open, selectionKey]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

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

  if (!open) return null;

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
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setError(null);
    setSuccessMsg(null);
    setRunningAction(action);
    try {
      const res = await runCanvasAiApi(
        {
          action,
          canvasTitle: canvasTitle.slice(0, 200),
          cards: buildCardsPayload(),
          focusPrompt: focusPrompt.trim().slice(0, 1000),
          diagramType: action === "generate_diagram" ? diagramType : undefined,
          targetDocumentId:
            action === "generate_flashcards" ? activeDocId || null : null,
          count: action === "generate_flashcards" ? 6 : 3,
          locale,
        },
        controller.signal
      );

      if (controller.signal.aborted) return;

      if (action === "generate_diagram") {
        if (res.nodes && res.nodes.length > 0 && onDiagramResult) {
          onDiagramResult({
            diagramType: res.diagramType || diagramType,
            direction: res.direction || "TB",
            nodes: res.nodes,
            edges: res.edges || [],
          });
          onClose();
        } else {
          setError(
            locale === "vi"
              ? "AI không trả về cấu trúc sơ đồ hợp lệ."
              : "AI did not return a valid diagram."
          );
        }
      } else if (action === "synthesize") {
        if (res.markdown) {
          onSynthesizeResult({
            title: res.title || (locale === "vi" ? "Tổng hợp" : "Synthesis"),
            markdown: res.markdown,
            edgeLabel:
              res.edgeLabel || (locale === "vi" ? "tổng hợp" : "synthesizes"),
          });
          onClose();
        } else {
          setError(t("canvasAiCreateCardsFailed"));
        }
      } else if (action === "expand") {
        if (res.branches?.length) {
          onExpandResult(res.branches);
          onClose();
        } else {
          setError(t("canvasAiCreateCardsFailed"));
        }
      } else if (action === "generate_flashcards") {
        setSuccessMsg(`${t("canvasAiFlashcardsCreated")} (${res.count ?? 0})`);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(
        err instanceof Error && err.message
          ? err.message
          : t("canvasAiCreateCardsFailed")
      );
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setRunningAction(null);
      }
    }
  };

  const hasCards = selectedNodes.length > 0;
  const canGenerateDiagram = hasCards || focusPrompt.trim().length > 0;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute right-4 top-14 z-50 w-80 max-w-[calc(100%-2rem)] rounded-2xl border p-3 shadow-2xl space-y-2.5"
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
            {t("canvasAiMenu")}
            {hasCards ? ` (${selectedNodes.length})` : ""}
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

      <textarea
        rows={2}
        value={focusPrompt}
        onChange={(e) => setFocusPrompt(e.target.value)}
        placeholder={
          locale === "vi"
            ? "Mô tả sơ đồ muốn tạo hoặc hướng AI tập trung..."
            : "Describe a diagram to generate or AI focus..."
        }
        className="w-full resize-none rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
      />

      {/* AI Diagram Studio */}
      {onDiagramResult && (
        <div
          className="space-y-1.5 rounded-xl border p-2"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-primary)",
          }}
        >
          <div className="flex flex-wrap gap-1">
            {DIAGRAM_KINDS.map((k) => {
              const active = diagramType === k.id;
              return (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setDiagramType(k.id)}
                  className="rounded-md px-1.5 py-0.5 text-[10px] font-medium cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "var(--bg-elevated)",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                    border: `1px solid ${active ? "var(--accent)" : "var(--border-subtle)"}`,
                  }}
                >
                  {locale === "vi" ? k.labelVi : k.labelEn}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={runningAction !== null || !canGenerateDiagram}
            onClick={() => handleRun("generate_diagram")}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: "var(--accent)",
              color: "#ffffff",
            }}
          >
            {runningAction === "generate_diagram" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Workflow className="h-3.5 w-3.5" />
            )}
            <span>
              {locale === "vi" ? "Tạo sơ đồ AI (Diagram Studio)" : "Generate AI Diagram"}
            </span>
          </button>
        </div>
      )}

      {/* Selected-card Knowledge Actions */}
      {hasCards && (
        <div className="space-y-1.5">
          <button
            type="button"
            disabled={runningAction !== null}
            onClick={() => handleRun("synthesize")}
            className="flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs transition-colors hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-50"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {runningAction === "synthesize" ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <Layers className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
            )}
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{t("canvasAiSynthesize")}</div>
              <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                {locale === "vi"
                  ? "Tạo thẻ tổng hợp kết nối từ các thẻ đã chọn"
                  : "Create a synthesis card linked from selected cards"}
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={runningAction !== null}
            onClick={() => handleRun("expand")}
            className="flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs transition-colors hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-50"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {runningAction === "expand" ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <GitBranch className="h-4 w-4 shrink-0" style={{ color: "#10b981" }} />
            )}
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{t("canvasAiExpand")}</div>
              <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                {locale === "vi"
                  ? "Phát triển thêm 2–4 nhánh ý tưởng con"
                  : "Branch out 2–4 sub-idea cards"}
              </div>
            </div>
          </button>

          <div
            className="rounded-xl border p-2 space-y-1.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {documents.length > 0 && (
              <select
                value={activeDocId}
                onChange={(e) => setTargetDocId(e.target.value)}
                className="w-full rounded-lg border px-2 py-1 text-[11px] outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {documents.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.title}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              disabled={runningAction !== null || documents.length === 0}
              onClick={() => handleRun("generate_flashcards")}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-50"
            >
              {runningAction === "generate_flashcards" ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <GraduationCap className="h-4 w-4 shrink-0" style={{ color: "#f59e0b" }} />
              )}
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{t("canvasAiFlashcards")}</div>
                <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                  {locale === "vi"
                    ? "Tạo thẻ ôn tập FSRS từ các thẻ đã chọn"
                    : "Create FSRS flashcards from selected cards"}
                </div>
              </div>
            </button>
          </div>
        </div>
      )}

      {error && (
        <div
          className="flex items-start gap-1.5 rounded-lg p-2 text-[11px]"
          style={{
            backgroundColor: "var(--danger-soft)",
            color: "var(--danger)",
          }}
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div
          className="flex items-center gap-1.5 rounded-lg p-2 text-[11px]"
          style={{
            backgroundColor: "rgba(16, 185, 129, 0.12)",
            color: "#10b981",
          }}
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
    </div>
  );
}
