"use client";

import { AlertCircle, Loader2, Network } from "lucide-react";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import { MindmapDiagramView } from "./MindmapDiagramView";

interface MindmapActiveSummary {
  mermaidCode: string;
  scopeKey: string;
  scopeLabel: string;
  summaryMarkdown: string;
}

export function MindmapPanelBody({
  documentId,
  currentUnit,
  locale,
  errorMsg,
  loadingList,
  summariesCount,
  active,
  repairing,
  onRepair,
  onNavigate,
  onAskTutor,
  onCreateFlashcardFromText,
}: {
  documentId: string;
  currentUnit: number;
  locale: string;
  errorMsg: string | null;
  loadingList: boolean;
  summariesCount: number;
  active: MindmapActiveSummary | null;
  repairing: boolean;
  onRepair: (errorMessage: string) => void;
  onNavigate?: (unitIndex: number) => void;
  onAskTutor?: (
    prompt: string,
    unitIndex: number,
    overrideScope?: "unit" | "book"
  ) => void;
  onCreateFlashcardFromText?: (
    front: string,
    back: string,
    unitIndex: number
  ) => void;
}) {
  return (
    <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
      {errorMsg && (
        <div
          className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs"
          style={{
            backgroundColor: "var(--danger-soft)",
            color: "var(--danger)",
          }}
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loadingList && summariesCount === 0 ? (
        <div className="py-12 flex justify-center">
          <Loader2
            className="h-5 w-5 animate-spin"
            style={{ color: "var(--text-muted)" }}
          />
        </div>
      ) : !active ? (
        <div className="py-12 text-center space-y-2">
          <Network
            className="mx-auto h-7 w-7"
            style={{ color: "var(--text-muted)" }}
          />
          <p
            className="text-xs max-w-xs mx-auto"
            style={{ color: "var(--text-secondary)" }}
          >
            {locale === "vi"
              ? "Tạo bản tóm tắt có trích dẫn và Mindmap tương tác (hỗ trợ chế độ Ẩn nhãn tự nhớ) cho toàn bộ tài liệu hoặc mục đang đọc."
              : "Generate a cited study summary and interactive Mindmap (with Occlusion Self-Test mode) for the whole book or current unit."}
          </p>
        </div>
      ) : (
        <>
          <MindmapDiagramView
            documentId={documentId}
            mermaidCode={active.mermaidCode}
            scopeKey={active.scopeKey}
            scopeLabel={active.scopeLabel}
            currentUnit={currentUnit}
            repairing={repairing}
            onRepair={onRepair}
            onNavigate={onNavigate}
            onAskTutor={onAskTutor}
            onCreateFlashcardFromText={onCreateFlashcardFromText}
          />

          <div
            className="rounded-xl border p-3.5 space-y-2.5"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold">{active.scopeLabel}</span>
            </div>
            <NoteMarkdown
              content={active.summaryMarkdown}
              onNavigate={onNavigate}
            />
          </div>
        </>
      )}
    </div>
  );
}
