"use client";

import { ExpandedPreviewDialog } from "@/components/shared/ExpandedPreviewDialog";
import React from "react";
import type { ThemeMode } from "@/components/providers/AppProvider";
import type { Locale } from "@/lib/i18n/translations";
import type { NoteCanvasItem } from "@/contracts";
import { MermaidSurface } from "./MermaidBlockParts";
import { useMermaidBlock } from "./useMermaidBlock";

export interface MermaidBlockProps {
  code: string;
  themeOverride?: ThemeMode;
  localeOverride?: Locale;
  documentId?: string | null;
  noteTitle?: string;
  noteContent?: string;
  defaultUnitIndex?: number;
  defaultTutorScope?: "unit" | "book";
  stageClassName?: string;
  compactMargin?: boolean;
  /** Stretch edge-to-edge to fill 100% of parent height/width (e.g. inside Artifact Studio). */
  fillContainer?: boolean;
  emptyMessage?: string;
  repairing?: boolean;
  onRepairMermaid?: (errorMessage: string) => void;
  onChangeCode?: (nextCode: string) => void;
  onEditSource?: () => void;
  onNavigateUnit?: (unitIndex: number) => void;
  onOpenWikiLink?: (targetTitle: string) => void;
  onAskTutor?: (
    prompt: string,
    unitIndex: number,
    overrideScope?: "unit" | "book"
  ) => void;
  onCreateFlashcard?: (front: string, back: string, unitIndex: number) => void;
  onOpenCanvas?: (canvas: NoteCanvasItem) => void;
}

export const MermaidBlock = React.memo(function MermaidBlock({
  code,
  themeOverride,
  localeOverride,
  documentId = null,
  noteTitle = "",
  noteContent = "",
  defaultUnitIndex = 1,
  defaultTutorScope,
  stageClassName = "h-[350px]",
  compactMargin = false,
  fillContainer = false,
  emptyMessage,
  repairing = false,
  onRepairMermaid,
  onChangeCode,
  onEditSource,
  onNavigateUnit,
  onOpenWikiLink,
  onAskTutor,
  onCreateFlashcard,
  onOpenCanvas,
}: MermaidBlockProps) {
  const m = useMermaidBlock({
    code,
    themeOverride,
    localeOverride,
    documentId,
    noteTitle,
    noteContent,
    repairing,
    onRepairMermaid,
    onChangeCode,
    onOpenCanvas,
  });

  const surfaceProps = {
    m,
    code,
    noteTitle,
    defaultUnitIndex,
    defaultTutorScope,
    stageClassName,
    compactMargin,
    fillContainer,
    emptyMessage,
    onRepairMermaid,
    onChangeCode,
    onEditSource,
    onNavigateUnit,
    onOpenWikiLink,
    onAskTutor,
    onCreateFlashcard,
  };

  return (
    <>
      <div
        ref={m.wrapperRef}
        data-pw-no-decorate="true"
        className={fillContainer ? "h-full w-full" : undefined}
      >
        {m.fullscreen ? (
          <div
            className={`${compactMargin ? "" : "my-4"} flex items-center justify-center rounded-xl border font-sans not-prose text-xs ${stageClassName}`}
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            <span>
              {m.locale === "vi"
                ? "Đang xem sơ đồ mở rộng..."
                : "Viewing expanded diagram..."}
            </span>
          </div>
        ) : (
          <MermaidSurface {...surfaceProps} isFullscreen={false} />
        )}
      </div>

      {m.fullscreen && (
        <ExpandedPreviewDialog label={m.diagramBadge} onDismiss={() => m.setFullscreen(false)}>
          <MermaidSurface {...surfaceProps} isFullscreen={true} />
        </ExpandedPreviewDialog>
      )}
    </>
  );
});
