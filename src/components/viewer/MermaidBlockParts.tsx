"use client";

import { AlertTriangle, Loader2, Wrench } from "lucide-react";
import {
  addChildMindmapNode,
  deleteMindmapNode,
  renameMindmapNode,
} from "@/lib/mindmap/mindmap-tree-ops";
import { MermaidInteractiveStage } from "./MermaidInteractiveStage";
import { MermaidNodeActionBar } from "./MermaidNodeActionBar";
import { MermaidStatusStrip } from "./MermaidStatusStrip";
import { MermaidHeaderToolbar } from "./MermaidHeaderToolbar";
import type { useMermaidBlock } from "./useMermaidBlock";

type MermaidBlockState = ReturnType<typeof useMermaidBlock>;

function MermaidSurfaceBody({
  m,
  code,
  isFullscreen,
  isExpanded,
  stageClassName,
  emptyMessage,
}: {
  m: MermaidBlockState;
  code: string;
  isFullscreen: boolean;
  isExpanded: boolean;
  stageClassName: string;
  emptyMessage?: string;
}) {
  return (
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
  );
}

export function MermaidSurface({
  m,
  code,
  noteTitle,
  defaultUnitIndex,
  defaultTutorScope,
  stageClassName,
  compactMargin,
  fillContainer,
  emptyMessage,
  isFullscreen,
  onRepairMermaid,
  onChangeCode,
  onEditSource,
  onNavigateUnit,
  onOpenWikiLink,
  onAskTutor,
  onCreateFlashcard,
}: {
  m: MermaidBlockState;
  code: string;
  noteTitle: string;
  defaultUnitIndex: number;
  defaultTutorScope?: "unit" | "book";
  stageClassName: string;
  compactMargin: boolean;
  fillContainer: boolean;
  emptyMessage?: string;
  isFullscreen: boolean;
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
}) {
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

      <MermaidSurfaceBody
        m={m}
        code={code}
        isFullscreen={isFullscreen}
        isExpanded={isExpanded}
        stageClassName={stageClassName}
        emptyMessage={emptyMessage}
      />
    </div>
  );
}
