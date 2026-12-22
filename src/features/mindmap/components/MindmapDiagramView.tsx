"use client";

import dynamic from "next/dynamic";
import { useApp } from "@/components/providers/AppProvider";

const MermaidBlock = dynamic(
  () => import("@/components/viewer/MermaidBlock").then((m) => m.MermaidBlock),
  {
    ssr: false,
    loading: () => (
      <div
        className="h-64 w-full animate-pulse rounded-xl"
        style={{ backgroundColor: "var(--bg-secondary)" }}
      />
    ),
  }
);

/**
 * Transforms a Mermaid flowchart so non-root node labels are masked (`? #1`, `? #2`...)
 * unless their 1-based index is present in `revealedIndices` (Occlusion Self-Test mode).
 */
export function buildOccludedMermaid(
  code: string,
  revealedIndices: Set<number>
): { occludedCode: string; totalMasks: number } {
  let maskIdx = 0;
  let rootId: string | null = null;
  const nodeMaskMap = new Map<string, number>();

  const occludedCode = code.replace(
    /(\b[A-Za-z0-9_-]+)\s*\["([^"\n]+)"\]/g,
    (full, nodeId: string, label: string) => {
      if (rootId === null) {
        // Keep all occurrences of the Root node visible as the memory anchor
        rootId = nodeId;
        return full;
      }
      if (nodeId === rootId) {
        return full;
      }
      let idx = nodeMaskMap.get(nodeId);
      if (idx === undefined) {
        idx = ++maskIdx;
        nodeMaskMap.set(nodeId, idx);
      }
      if (revealedIndices.has(idx)) {
        return `${nodeId}["✓ ${label}"]`;
      }
      return `${nodeId}["? #${idx}"]`;
    }
  );

  return { occludedCode, totalMasks: maskIdx };
}

interface MindmapDiagramViewProps {
  documentId?: string | null;
  mermaidCode: string;
  scopeKey: string;
  scopeLabel: string;
  currentUnit: number;
  repairing?: boolean;
  onRepair?: (errorMessage: string) => void;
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
}

export function MindmapDiagramView({
  documentId = null,
  mermaidCode,
  scopeKey,
  scopeLabel,
  currentUnit,
  repairing = false,
  onRepair,
  onNavigate,
  onAskTutor,
  onCreateFlashcardFromText,
}: MindmapDiagramViewProps) {
  const { locale } = useApp();
  const isWholeBook = scopeKey.startsWith("book");
  const targetUnitMatch = scopeKey.match(/^unit-(\d+)/);
  const targetUnit = targetUnitMatch ? Number(targetUnitMatch[1]) : currentUnit;

  return (
    <MermaidBlock
      code={mermaidCode}
      documentId={documentId}
      noteTitle={scopeLabel}
      defaultUnitIndex={targetUnit}
      defaultTutorScope={isWholeBook ? "book" : "unit"}
      stageClassName="h-[370px]"
      compactMargin
      repairing={repairing}
      onRepairMermaid={onRepair}
      onNavigateUnit={onNavigate}
      onAskTutor={onAskTutor}
      onCreateFlashcard={onCreateFlashcardFromText}
      emptyMessage={
        locale === "vi"
          ? "Bản tóm tắt này không có sơ đồ Mermaid."
          : "No Mermaid diagram available for this summary."
      }
    />
  );
}
