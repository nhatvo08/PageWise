"use client";

import {
  AlertCircle,
  CheckCircle2,
  GitBranch,
  GraduationCap,
  Layers,
  Loader2,
  Workflow,
} from "lucide-react";
import type { useApp } from "@/components/providers/AppProvider";
import type { JsonCanvasNode, NoteItem } from "@/contracts";
import type { Locale } from "@/lib/i18n/translations";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import type { CanvasAiAction } from "../../schemas";

type Translator = ReturnType<typeof useApp>["t"];

export type DiagramKind =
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

export function buildCanvasCardsPayload(
  selectedNodes: JsonCanvasNode[],
  noteMap: Map<string, NoteItem>
) {
  return selectedNodes.slice(0, 20).map((n) => {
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
}

export function DiagramStudioSection({
  diagramType,
  runningAction,
  canGenerateDiagram,
  locale,
  onSelectDiagramType,
  onGenerate,
}: {
  diagramType: DiagramKind;
  runningAction: CanvasAiAction | null;
  canGenerateDiagram: boolean;
  locale: Locale;
  onSelectDiagramType: (kind: DiagramKind) => void;
  onGenerate: () => void;
}) {
  return (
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
              onClick={() => onSelectDiagramType(k.id)}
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
        onClick={onGenerate}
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
          {locale === "vi"
            ? "Tạo sơ đồ AI (Diagram Studio)"
            : "Generate AI Diagram"}
        </span>
      </button>
    </div>
  );
}

export function CanvasCardActionsSection({
  runningAction,
  documents,
  activeDocId,
  locale,
  t,
  onSelectTargetDoc,
  onRun,
}: {
  runningAction: CanvasAiAction | null;
  documents: VaultDocSummary[];
  activeDocId: string;
  locale: Locale;
  t: Translator;
  onSelectTargetDoc: (docId: string) => void;
  onRun: (action: CanvasAiAction) => void;
}) {
  return (
    <div className="space-y-1.5">
      <button
        type="button"
        disabled={runningAction !== null}
        onClick={() => onRun("synthesize")}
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
        onClick={() => onRun("expand")}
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
            onChange={(e) => onSelectTargetDoc(e.target.value)}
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
          onClick={() => onRun("generate_flashcards")}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-50"
        >
          {runningAction === "generate_flashcards" ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          ) : (
            <GraduationCap
              className="h-4 w-4 shrink-0"
              style={{ color: "#f59e0b" }}
            />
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
  );
}

export function CanvasAiFeedbackBanners({
  error,
  successMsg,
}: {
  error: string | null;
  successMsg: string | null;
}) {
  return (
    <>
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
    </>
  );
}
