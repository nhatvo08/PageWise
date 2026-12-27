"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Sparkles, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { JsonCanvasNode, NoteItem } from "@/contracts";
import { runCanvasAiApi } from "../../api";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import type { CanvasAiAction } from "../../schemas";
import {
  buildCanvasCardsPayload,
  CanvasAiFeedbackBanners,
  CanvasCardActionsSection,
  DiagramStudioSection,
  type DiagramKind,
} from "./CanvasAiPopoverParts";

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

type CanvasAiApiResult = Awaited<ReturnType<typeof runCanvasAiApi>>;

function handleCanvasAiResult(
  action: CanvasAiAction,
  res: CanvasAiApiResult,
  opts: {
    diagramType: DiagramKind;
    locale: "vi" | "en";
    t: ReturnType<typeof useApp>["t"];
    onDiagramResult?: (payload: AiDiagramGeneratedPayload) => void;
    onSynthesizeResult: CanvasAiPopoverProps["onSynthesizeResult"];
    onExpandResult: CanvasAiPopoverProps["onExpandResult"];
    onClose: () => void;
    setError: (msg: string | null) => void;
    setSuccessMsg: (msg: string | null) => void;
  }
) {
  const {
    diagramType,
    locale,
    t,
    onDiagramResult,
    onSynthesizeResult,
    onExpandResult,
    onClose,
    setError,
    setSuccessMsg,
  } = opts;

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
    return;
  }

  if (action === "synthesize") {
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
    return;
  }

  if (action === "expand") {
    if (res.branches?.length) {
      onExpandResult(res.branches);
      onClose();
    } else {
      setError(t("canvasAiCreateCardsFailed"));
    }
    return;
  }

  if (action === "generate_flashcards") {
    setSuccessMsg(`${t("canvasAiFlashcardsCreated")} (${res.count ?? 0})`);
  }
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
          cards: buildCanvasCardsPayload(selectedNodes, noteMap),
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

      handleCanvasAiResult(action, res, {
        diagramType,
        locale,
        t,
        onDiagramResult,
        onSynthesizeResult,
        onExpandResult,
        onClose,
        setError,
        setSuccessMsg,
      });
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

      {onDiagramResult && (
        <DiagramStudioSection
          diagramType={diagramType}
          runningAction={runningAction}
          canGenerateDiagram={canGenerateDiagram}
          locale={locale}
          onSelectDiagramType={setDiagramType}
          onGenerate={() => void handleRun("generate_diagram")}
        />
      )}

      {hasCards && (
        <CanvasCardActionsSection
          runningAction={runningAction}
          documents={documents}
          activeDocId={activeDocId}
          locale={locale}
          t={t}
          onSelectTargetDoc={setTargetDocId}
          onRun={(action) => void handleRun(action)}
        />
      )}

      <CanvasAiFeedbackBanners error={error} successMsg={successMsg} />
    </div>
  );
}
