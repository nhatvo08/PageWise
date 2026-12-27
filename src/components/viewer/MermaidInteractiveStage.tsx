"use client";

import { useMemo } from "react";
import type { Locale, TranslationKey } from "@/lib/i18n/translations";
import { sanitizeSvgMarkup } from "@/lib/security/client-sanitize";
import {
  MermaidStageHud,
  useMermaidStageTransform,
  useSvgNodeVisualStates,
  type MermaidNodeClickInfo,
} from "./MermaidInteractiveStageParts";

export type { MermaidNodeClickInfo } from "./MermaidInteractiveStageParts";

export interface MermaidInteractiveStageProps {
  svg: string;
  /** Changes only when the underlying diagram changes (not on occlusion flips) so fit-to-view preserves pan/zoom during self-testing. */
  diagramKey: string;
  locale: Locale;
  t: (key: TranslationKey) => string;
  occlusionMode: boolean;
  selectedLabel: string | null;
  selectedDomId?: string | null;
  searchQuery: string;
  stageClassName?: string;
  onNodeClick: (info: MermaidNodeClickInfo) => void;
  onSearchMatchCountChange?: (count: number) => void;
}

export function MermaidInteractiveStage({
  svg,
  diagramKey,
  locale,
  t,
  occlusionMode,
  selectedLabel,
  selectedDomId = null,
  searchQuery,
  stageClassName = "h-[360px]",
  onNodeClick,
  onSearchMatchCountChange,
}: MermaidInteractiveStageProps) {
  const sanitizedSvg = useMemo(() => sanitizeSvgMarkup(svg), [svg]);
  const {
    viewportRef,
    hostRef,
    transform,
    isDragging,
    fitToView,
    resetActualSize,
    zoomBy,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handleDoubleClick,
  } = useMermaidStageTransform({
    svg,
    diagramKey,
    stageClassName,
    onNodeClick,
  });

  useSvgNodeVisualStates({
    hostRef,
    svg,
    occlusionMode,
    selectedLabel,
    selectedDomId,
    searchQuery,
    onSearchMatchCountChange,
  });

  return (
    <div
      ref={viewportRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDoubleClick={handleDoubleClick}
      className={`pw-diagram-stage relative ${stageClassName} w-full overflow-hidden rounded-xl border select-none touch-none ${
        isDragging ? "cursor-grabbing" : "cursor-grab"
      }`}
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <div
        ref={hostRef}
        className={`mermaid-svg-host absolute left-0 top-0 origin-top-left ${isDragging ? "will-change-transform" : ""}`}
        style={{
          transform: `translate3d(${transform.x}px, ${transform.y}px, 0) scale(${transform.scale})`,
        }}
        dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
      />

      <MermaidStageHud
        locale={locale}
        t={t}
        occlusionMode={occlusionMode}
        scale={transform.scale}
        onZoomBy={zoomBy}
        onResetActualSize={resetActualSize}
        onFitToView={fitToView}
      />
    </div>
  );
}
