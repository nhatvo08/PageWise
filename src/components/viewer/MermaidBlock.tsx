"use client";

import { ExpandedPreviewDialog } from "@/components/shared/ExpandedPreviewDialog";
import React from "react";
import { AlertTriangle, Loader2, Wrench } from "lucide-react";
import type { ThemeMode } from "@/components/providers/AppProvider";
import type { Locale } from "@/lib/i18n/translations";
import type { NoteCanvasItem } from "@/contracts";
import {
  addChildMindmapNode,
  deleteMindmapNode,
  renameMindmapNode,
} from "@/features/mindmap";
import { MermaidInteractiveStage } from "./MermaidInteractiveStage";
import { MermaidNodeActionBar } from "./MermaidNodeActionBar";
import { MermaidStatusStrip } from "./MermaidStatusStrip";
import { MermaidHeaderToolbar } from "./MermaidHeaderToolbar";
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

  const renderSurface = (isFullscreen: boolean) => {
    const isExpanded = isFullscreen || fillContainer;
    return (
      <div
        className={`flex flex-col overflow-hidden ${
          isExpanded
            ? "h-full w-full font-sans not-prose"
            : `${compactMargin ? "" : "my-4"} rounded-xl border font-sans not-prose shadow-xs`
        }`}
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <MermaidHeaderToolbar
          t={m.t}
          locale={m.locale}
          diagramBadge={m.diagramBadge}
          isFullscreen={isFullscreen}
          canOcclude={m.canOcclude}
          occlusionMode={m.occlusionMode}
          revealedCount={m.revealedMasks.size}
          totalMasks={m.totalMasks}
          showSource={m.showSource}
          hasSvg={Boolean(m.svg)}
          searchOpen={m.searchOpen}
          searchQuery={m.searchQuery}
          searchMatches={m.searchMatches}
          canEditTree={m.canEditTree}
          canUseAi={Boolean(onChangeCode || onRepairMermaid)}
          canExportCanvas={m.canTreeActions}
          hasError={Boolean(m.error)}
          isRepairBusy={m.isRepairBusy}
          exportBusy={m.exportBusy}
          copiedCode={m.copiedCode}
          hasCustomEditSource={Boolean(onEditSource) && !isFullscreen}
          onToggleOcclusion={() => {
            const next = !m.occlusionMode;
            m.setShowSource(false);
            m.setOcclusionMode(next);
            m.setRevealedMasks(new Set());
            m.setSelectedNode(null);
            m.setSelectedDomId(null);
          }}
          onRevealAllMasks={() =>
            m.setRevealedMasks(
              new Set(Array.from({ length: m.totalMasks }, (_, i) => i + 1))
            )
          }
          onResetMasks={() => m.setRevealedMasks(new Set())}
          onSearchOpenChange={m.setSearchOpen}
          onSearchQueryChange={m.setSearchQuery}
          onFullscreenChange={m.setFullscreen}
          onToggleDirection={m.canEditTree ? m.handleToggleDirection : undefined}
          onAiSimplify={
            onChangeCode
              ? () => void m.runMermaidAi("simplify_mermaid")
              : undefined
          }
          onAiRepair={
            m.canRepair
              ? () => m.handleRepairError(m.error || "Syntax error")
              : undefined
          }
          onDownloadPng={() => void m.handleDownloadPng()}
          onDownloadSvg={() => void m.handleDownloadSvg()}
          onCopyImage={() => void m.handleCopyImage()}
          onExportCanvas={
            m.canTreeActions ? () => void m.handleExportCanvas() : undefined
          }
          onToggleSource={() => {
            if (onEditSource && !isFullscreen) {
              onEditSource();
            } else {
              m.setShowSource((s) => !s);
            }
          }}
          onCopyCode={m.handleCopyCode}
        />

        <MermaidStatusStrip
          t={m.t}
          aiUndoCode={m.aiUndoCode}
          createdCanvas={m.createdCanvas}
          statusMsg={m.statusMsg}
          actionError={m.actionError}
          hasChangeCode={Boolean(onChangeCode)}
          onUndo={() => {
            if (m.aiUndoCode && onChangeCode) {
              onChangeCode(m.aiUndoCode);
              m.setAiUndoCode(null);
            }
          }}
          onDismiss={() => {
            m.setAiUndoCode(null);
            m.setCreatedCanvas(null);
            m.setStatusMsg(null);
            m.setActionError(null);
          }}
        />

        {m.selectedNode && !m.occlusionMode && !m.showSource && (
          <MermaidNodeActionBar
            node={m.selectedNode}
            locale={m.locale}
            t={m.t}
            canEditTree={m.canEditTree}
            aiBusy={m.aiBusy}
            onRenameNode={(nodeId, nextLabel) =>
              m.applyTreeUpdate((tree) =>
                renameMindmapNode(tree, nodeId, nextLabel)
              )
            }
            onAddChildNode={(parentId, childLabel) =>
              m.applyTreeUpdate((tree) =>
                addChildMindmapNode(tree, parentId, childLabel)
              )
            }
            onDeleteNode={(nodeId) =>
              m.applyTreeUpdate((tree) => deleteMindmapNode(tree, nodeId))
            }
            onAiExpandNode={
              onChangeCode
                ? (label) =>
                    void m.runMermaidAi("expand_mermaid_node", {
                      nodeLabel: label,
                    })
                : undefined
            }
            onOpenWikiLink={onOpenWikiLink}
            onNavigateUnit={onNavigateUnit}
            onAskTutor={
              onAskTutor
                ? (label, unitIdx) => {
                    const targetUnit = unitIdx || defaultUnitIndex;
                    const targetScope =
                      defaultTutorScope ?? (unitIdx ? "unit" : "book");
                    const prompt =
                      m.locale === "vi"
                        ? `Hãy giải thích sâu khái niệm "${label}" trong "${noteTitle || "tài liệu này"}", mối liên hệ với các nhánh khác và cho 1 ví dụ cụ thể.`
                        : `Explain the concept "${label}" from "${noteTitle || "this document"}" deeply, how it connects to neighboring branches, and give a concrete example.`;
                    onAskTutor(prompt, targetUnit, targetScope);
                  }
                : undefined
            }
            onCreateFlashcard={
              onCreateFlashcard
                ? (label, unitIdx) =>
                    onCreateFlashcard(
                      m.locale === "vi"
                        ? `Giải thích vai trò & cơ chế của "${label}":`
                        : `Explain the role and mechanism of "${label}":`,
                      "",
                      unitIdx || defaultUnitIndex
                    )
                : undefined
            }
            onClose={() => {
              m.setSelectedNode(null);
              m.setSelectedDomId(null);
            }}
          />
        )}

        <div
          className={
            isExpanded
              ? `flex-1 min-h-0 flex flex-col overflow-auto ${isFullscreen ? "p-2 sm:p-3" : ""}`
              : "p-2.5"
          }
        >
          {m.showSource ? (
            <pre
              className="m-0 p-3 overflow-x-auto text-xs font-mono leading-relaxed rounded-lg"
              style={{
                backgroundColor: "var(--bg-primary)",
                color: "var(--text-primary)",
              }}
            >
              <code>{code}</code>
            </pre>
          ) : !code.trim() ? (
            <p
              className="py-10 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              {emptyMessage ||
                (m.locale === "vi"
                  ? "Không có mã sơ đồ Mermaid."
                  : "No Mermaid diagram available.")}
            </p>
          ) : m.rendering && !m.svg ? (
            <div
              className="flex h-44 items-center justify-center gap-2 text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              <Loader2
                className="h-4 w-4 animate-spin"
                style={{ color: "var(--accent)" }}
              />
              <span>
                {m.locale === "vi" ? "Đang vẽ sơ đồ..." : "Rendering..."}
              </span>
            </div>
          ) : m.error ? (
            <div className="p-2 space-y-2">
              <div
                className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs"
                style={{
                  backgroundColor: "var(--danger-soft)",
                  color: "var(--danger)",
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{m.error}</span>
                </div>
                {m.canRepair && (
                  <button
                    type="button"
                    disabled={m.isRepairBusy}
                    onClick={() => m.handleRepairError(m.error || "Syntax error")}
                    className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold cursor-pointer shrink-0 disabled:opacity-50"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--danger)",
                      color: "var(--danger)",
                    }}
                  >
                    {m.isRepairBusy ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Wrench className="h-3 w-3" />
                    )}
                    <span>{m.t("mapAiRepair")}</span>
                  </button>
                )}
              </div>
              <pre
                className="m-0 p-3 rounded-lg overflow-x-auto text-xs font-mono"
                style={{ backgroundColor: "var(--bg-secondary)" }}
              >
                <code>{code}</code>
              </pre>
            </div>
          ) : m.scopedSvg ? (
            <MermaidInteractiveStage
              svg={m.scopedSvg}
              diagramKey={`${code}::${m.theme}`}
              locale={m.locale}
              t={m.t}
              occlusionMode={m.occlusionMode}
              selectedLabel={m.selectedNode?.label ?? null}
              selectedDomId={m.selectedDomId}
              searchQuery={m.searchQuery}
              stageClassName={
                isExpanded
                  ? `flex-1 min-h-0 ${isFullscreen ? "" : "!border-0 !rounded-none"}`
                  : stageClassName
              }
              onNodeClick={m.handleStageNodeClick}
              onSearchMatchCountChange={m.setSearchMatches}
            />
          ) : (
            <div className="h-32" />
          )}
        </div>
      </div>
    );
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
          renderSurface(false)
        )}
      </div>

      {m.fullscreen && (
        <ExpandedPreviewDialog label={m.diagramBadge} onDismiss={() => m.setFullscreen(false)}>
          {renderSurface(true)}
        </ExpandedPreviewDialog>
      )}
    </>
  );
});
