"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Eye,
  EyeOff,
  Loader2,
  Maximize2,
  Network,
  RotateCcw,
  Search,
  Sparkles,
  Undo2,
  Wrench,
  X,
} from "lucide-react";
import {
  useOptionalApp,
  type ThemeMode,
} from "@/components/providers/AppProvider";
import {
  translations,
  type Locale,
  type TranslationKey,
} from "@/lib/i18n/translations";
import type { NoteCanvasItem } from "@/contracts";
import {
  addChildMindmapNode,
  buildOccludedMermaid,
  convertTreeToJsonCanvas,
  deleteMindmapNode,
  detectFlowchartDirection,
  findMindmapNodeByMatch,
  parseMermaidToTree,
  renameMindmapNode,
  serializeTreeToMermaid,
  toggleFlowchartDirection,
} from "@/features/mindmap";
import {
  getCachedMermaidSvg,
  renderMermaidQueued,
} from "./mermaid-queue";
import {
  copyPngBlobToClipboard,
  downloadBlobFile,
  renderSvgMarkupToPngBlob,
} from "./svg-export";
import {
  MermaidInteractiveStage,
  type MermaidNodeClickInfo,
} from "./MermaidInteractiveStage";
import {
  MermaidNodeActionBar,
  type SelectedMapNode,
} from "./MermaidNodeActionBar";
import { MermaidToolsMenu } from "./MermaidToolsMenu";

function detectDiagramType(code: string): string {
  const first = code
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith("%%"));
  if (!first) return "mermaid";
  return first.split(/[\s(]/)[0] || "mermaid";
}

function formatDiagramBadge(rawType: string): string {
  const key = rawType.toLowerCase();
  const labels: Record<string, string> = {
    flowchart: "Flowchart",
    graph: "Flowchart",
    mindmap: "Mindmap",
    sequencediagram: "Sequence",
    classdiagram: "Class",
    statediagram: "State",
    "statediagram-v2": "State",
    erdiagram: "ER Diagram",
    gantt: "Gantt",
    pie: "Pie Chart",
    journey: "Journey",
    gitgraph: "Git Graph",
    timeline: "Timeline",
    quadrantchart: "Quadrant",
  };
  return labels[key] || rawType;
}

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
  const appCtx = useOptionalApp();
  const theme: ThemeMode = themeOverride ?? appCtx?.theme ?? "light";
  const locale: Locale = localeOverride ?? appCtx?.locale ?? "vi";
  const t = useCallback(
    (key: TranslationKey) =>
      appCtx ? appCtx.t(key) : translations[locale][key],
    [appCtx, locale]
  );

  const parsedTree = useMemo(
    () => parseMermaidToTree(code, noteTitle || "Mindmap"),
    [code, noteTitle]
  );
  const canTreeActions = Boolean(parsedTree);
  const canEditTree = Boolean(parsedTree && onChangeCode);

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(false);
  const [occlusionMode, setOcclusionMode] = useState(false);
  const [revealedMasks, setRevealedMasks] = useState<Set<number>>(
    () => new Set()
  );
  const [selectedNode, setSelectedNode] = useState<SelectedMapNode | null>(
    null
  );
  const [selectedDomId, setSelectedDomId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchMatches, setSearchMatches] = useState(0);
  const [showSource, setShowSource] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const rawInstanceId = useId();
  const instanceScope = useMemo(
    () => rawInstanceId.replace(/[^a-zA-Z0-9_-]/g, "") || "inst",
    [rawInstanceId]
  );

  const [svg, setSvg] = useState<string>(
    () => getCachedMermaidSvg(code, theme) || ""
  );
  const scopedSvg = useMemo(() => {
    if (!svg) return "";
    return svg.replace(
      /\bpw_mmd_\d+(?:_\d+)?/g,
      (match) => `${match}_${instanceScope}`
    );
  }, [svg, instanceScope]);
  const [error, setError] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);

  const [aiBusy, setAiBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [aiUndoCode, setAiUndoCode] = useState<string | null>(null);
  const [createdCanvas, setCreatedCanvas] = useState<NoteCanvasItem | null>(
    null
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const diagramType = detectDiagramType(code);
  const diagramBadge = formatDiagramBadge(diagramType);

  const { codeToRender, totalMasks } = useMemo(() => {
    if (!occlusionMode || !code.trim()) {
      return { codeToRender: code, totalMasks: 0 };
    }
    const { occludedCode, totalMasks: count } = buildOccludedMermaid(
      code,
      revealedMasks
    );
    return { codeToRender: occludedCode, totalMasks: count };
  }, [code, occlusionMode, revealedMasks]);

  const canOcclude = useMemo(() => {
    if (!code.trim()) return false;
    return buildOccludedMermaid(code, new Set()).totalMasks > 0;
  }, [code]);

  // Reset transient state when underlying diagram changes
  useEffect(() => {
    setOcclusionMode(false);
    setRevealedMasks(new Set());
    setSelectedNode(null);
    setSelectedDomId(null);
    setSearchQuery("");
  }, [code]);

  // Lazy trigger Mermaid render when scrolled near viewport
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "320px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!inView) return;
    if (!codeToRender.trim()) {
      setSvg("");
      setError(null);
      setRendering(false);
      return;
    }

    let cancelled = false;
    const cached = getCachedMermaidSvg(codeToRender, theme);
    if (cached) {
      setSvg(cached);
      setError(null);
      setRendering(false);
      return;
    }

    setRendering(true);
    setError(null);
    renderMermaidQueued(codeToRender, theme)
      .then((renderedSvg) => {
        if (!cancelled) {
          setSvg(renderedSvg);
          setRendering(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Mermaid render error");
          setRendering(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [inView, codeToRender, theme]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  const flashStatus = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg((cur) => (cur === msg ? null : cur)), 2400);
  };

  const applyTreeUpdate = (
    updater: (
      tree: NonNullable<typeof parsedTree>
    ) => NonNullable<typeof parsedTree>
  ) => {
    if (!parsedTree || !onChangeCode) return;
    const nextTree = updater(parsedTree);
    if (nextTree === parsedTree) return;
    const dir = detectFlowchartDirection(code);
    onChangeCode(serializeTreeToMermaid(nextTree, dir));
  };

  const handleToggleDirection = () => {
    if (!onChangeCode) return;
    const next = toggleFlowchartDirection(code);
    if (next !== code) {
      onChangeCode(next);
      setOcclusionMode(false);
    }
  };

  const runMermaidAi = async (
    action: "expand_mermaid_node" | "simplify_mermaid" | "repair_mermaid",
    extra?: { nodeLabel?: string; errorMessage?: string }
  ) => {
    if (!onChangeCode || aiBusy) return;
    setAiBusy(true);
    setActionError(null);
    try {
      const res = await fetch("/api/notes/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          documentId: documentId || null,
          title: noteTitle,
          content: noteContent.slice(0, 8000),
          mermaidCode: code,
          nodeLabel: extra?.nodeLabel || "",
          errorMessage: extra?.errorMessage || "",
          locale,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "AI action failed");
      if (typeof data.mermaidCode === "string" && data.mermaidCode.trim()) {
        setAiUndoCode(code);
        onChangeCode(data.mermaidCode.trim());
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "AI action failed");
    } finally {
      setAiBusy(false);
    }
  };

  const canRepair = Boolean(onRepairMermaid || onChangeCode);
  const isRepairBusy = aiBusy || repairing;

  const handleRepairError = (errMsg: string) => {
    if (onRepairMermaid) {
      onRepairMermaid(errMsg);
    } else if (onChangeCode) {
      void runMermaidAi("repair_mermaid", { errorMessage: errMsg });
    }
  };

  const ensureCleanSvg = async (): Promise<string> => {
    if (svg && !occlusionMode) return svg;
    const cached = getCachedMermaidSvg(code, theme);
    if (cached) return cached;
    return renderMermaidQueued(code, theme);
  };

  const handleDownloadSvg = async () => {
    setExportBusy(true);
    setActionError(null);
    try {
      const markup = await ensureCleanSvg();
      const blob = new Blob([markup], { type: "image/svg+xml;charset=utf-8" });
      downloadBlobFile(blob, `pagewise_${diagramType}.svg`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "SVG export failed");
    } finally {
      setExportBusy(false);
    }
  };

  const handleDownloadPng = async () => {
    setExportBusy(true);
    setActionError(null);
    try {
      const markup = await ensureCleanSvg();
      const blob = await renderSvgMarkupToPngBlob(markup, theme, 2);
      downloadBlobFile(blob, `pagewise_${diagramType}.png`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "PNG export failed");
    } finally {
      setExportBusy(false);
    }
  };

  const handleCopyImage = async () => {
    setExportBusy(true);
    setActionError(null);
    try {
      const markup = await ensureCleanSvg();
      const blob = await renderSvgMarkupToPngBlob(markup, theme, 2);
      const ok = await copyPngBlobToClipboard(blob);
      if (ok) {
        flashStatus(t("mapImageCopied"));
      } else {
        downloadBlobFile(blob, `pagewise_${diagramType}.png`);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Copy image failed");
    } finally {
      setExportBusy(false);
    }
  };

  const handleExportCanvas = async () => {
    if (!parsedTree || exportBusy) return;
    setExportBusy(true);
    setActionError(null);
    try {
      const canvasData = convertTreeToJsonCanvas(parsedTree, { documentId });
      const title = `${noteTitle || parsedTree.label || "Mindmap"} · Canvas`.slice(
        0,
        180
      );
      const res = await fetch("/api/notes/canvases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, data: canvasData }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error || "Canvas creation failed");
      const created = payload.canvas as NoteCanvasItem | undefined;
      if (created) {
        if (onOpenCanvas) {
          onOpenCanvas(created);
        } else {
          setCreatedCanvas(created);
        }
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Canvas export failed"
      );
    } finally {
      setExportBusy(false);
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(code)?.catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1600);
  };

  const handleStageNodeClick = useCallback(
    ({ domId, rawText }: MermaidNodeClickInfo) => {
      if (occlusionMode) {
        const maskMatch = rawText.match(/^\?\s*#(\d+)$/);
        if (maskMatch) {
          const num = Number(maskMatch[1]);
          setRevealedMasks((prev) => new Set(prev).add(num));
        }
        return;
      }

      const matched = findMindmapNodeByMatch(parsedTree, {
        domId,
        rawLabel: rawText,
      });

      setSelectedDomId(domId);
      if (matched) {
        setSelectedNode({
          id: matched.id,
          label: matched.label,
          level: matched.level,
          unitIndex: matched.unitIndex ?? null,
        });
      } else {
        setSelectedNode({
          id: null,
          label: rawText.replace(/^✓\s*/, ""),
          level: 1,
          unitIndex: null,
        });
      }
    },
    [occlusionMode, parsedTree]
  );

  const renderSurface = (isFullscreen: boolean) => (
    <div
      className={`flex flex-col overflow-hidden ${
        isFullscreen
          ? "h-full w-full"
          : `${compactMargin ? "" : "my-4"} rounded-xl border font-sans not-prose shadow-xs`
      }`}
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Unified Header Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-[11px] shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-secondary)",
        }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold tracking-tight"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            <Network className="h-3 w-3 shrink-0" />
            <span>{diagramBadge}</span>
          </span>

          {canOcclude && (
            <button
              type="button"
              onClick={() => {
                const next = !occlusionMode;
                setShowSource(false);
                setOcclusionMode(next);
                setRevealedMasks(new Set());
                setSelectedNode(null);
                setSelectedDomId(null);
              }}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer transition-colors"
              style={{
                backgroundColor: occlusionMode
                  ? "var(--accent)"
                  : "var(--bg-elevated)",
                borderColor: occlusionMode
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: occlusionMode
                  ? "var(--accent-foreground)"
                  : "var(--text-primary)",
              }}
              title={
                locale === "vi"
                  ? "Ẩn nhãn các nhánh để tự kiểm tra trí nhớ — bấm vào từng nút để lật"
                  : "Mask branch labels for active recall self-testing — click nodes to reveal"
              }
            >
              {occlusionMode ? (
                <EyeOff className="h-3 w-3" />
              ) : (
                <Eye className="h-3 w-3" />
              )}
              <span>
                {occlusionMode
                  ? `${t("mapModeOcclusion")} (${revealedMasks.size}/${totalMasks})`
                  : t("mapModeOcclusion")}
              </span>
            </button>
          )}

          {occlusionMode && totalMasks > 0 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setRevealedMasks(
                    new Set(Array.from({ length: totalMasks }, (_, i) => i + 1))
                  )
                }
                className="rounded-md border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                {t("mapOcclusionRevealAll")}
              </button>
              <button
                type="button"
                onClick={() => setRevealedMasks(new Set())}
                className="rounded-md border p-1 cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
                title={t("mapOcclusionReset")}
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1">
          {!showSource && svg && (
            searchOpen ? (
              <div
                className="flex items-center gap-1 rounded-md border px-2 py-0.5"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--accent)",
                }}
              >
                <Search
                  className="h-3 w-3 shrink-0"
                  style={{ color: "var(--text-muted)" }}
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setSearchQuery("");
                      setSearchOpen(false);
                    }
                  }}
                  placeholder={t("mapSearchNodes")}
                  className="w-28 sm:w-36 bg-transparent text-[11px] outline-none"
                  style={{ color: "var(--text-primary)" }}
                  autoFocus
                />
                {searchQuery.trim().length >= 2 && (
                  <span
                    className="rounded px-1 text-[9.5px] font-mono font-semibold"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    {searchMatches}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSearchOpen(false);
                  }}
                  className="p-0.5 cursor-pointer opacity-60 hover:opacity-100"
                  aria-label={t("cancel")}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="rounded-md p-1 hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                title={t("mapSearchNodes")}
                aria-label={t("mapSearchNodes")}
              >
                <Search className="h-3.5 w-3.5" />
              </button>
            )
          )}

          {isFullscreen ? (
            <button
              type="button"
              onClick={() => setFullscreen(false)}
              className="rounded-md border p-1 hover:opacity-80 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
              title={locale === "vi" ? "Đóng" : "Close"}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              className="rounded-md p-1 hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
              title={t("mapFullscreen")}
              aria-label={t("mapFullscreen")}
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}

          <MermaidToolsMenu
            t={t}
            canEditTree={canEditTree}
            canUseAi={Boolean(onChangeCode || onRepairMermaid)}
            canExportCanvas={canTreeActions}
            hasError={Boolean(error)}
            aiBusy={isRepairBusy}
            exportBusy={exportBusy}
            copiedCode={copiedCode}
            showSource={showSource}
            hasCustomEditSource={Boolean(onEditSource) && !isFullscreen}
            onToggleDirection={canEditTree ? handleToggleDirection : undefined}
            onAiSimplify={
              onChangeCode
                ? () => void runMermaidAi("simplify_mermaid")
                : undefined
            }
            onAiRepair={
              canRepair
                ? () => handleRepairError(error || "Syntax error")
                : undefined
            }
            onDownloadPng={() => void handleDownloadPng()}
            onDownloadSvg={() => void handleDownloadSvg()}
            onCopyImage={() => void handleCopyImage()}
            onExportCanvas={
              canTreeActions ? () => void handleExportCanvas() : undefined
            }
            onToggleSource={() => {
              if (onEditSource && !isFullscreen) {
                onEditSource();
              } else {
                setShowSource((s) => !s);
              }
            }}
            onCopyCode={handleCopyCode}
          />
        </div>
      </div>

      {/* AI Undo / Canvas Created / Status / Error Strip */}
      {(aiUndoCode || createdCanvas || statusMsg || actionError) && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px] shrink-0"
          style={{
            backgroundColor: actionError
              ? "var(--danger-soft)"
              : "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
            color: actionError ? "var(--danger)" : "var(--text-primary)",
          }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {actionError ? (
              <>
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{actionError}</span>
              </>
            ) : aiUndoCode ? (
              <>
                <Sparkles
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
                <span>{t("mapAiUpdated")}</span>
              </>
            ) : createdCanvas ? (
              <span>{t("mapCanvasCreated")}</span>
            ) : (
              <span>{statusMsg}</span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {aiUndoCode && onChangeCode && (
              <button
                type="button"
                onClick={() => {
                  onChangeCode(aiUndoCode);
                  setAiUndoCode(null);
                }}
                className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--accent)",
                  color: "var(--accent)",
                }}
              >
                <Undo2 className="h-3 w-3" />
                <span>{t("mapUndo")}</span>
              </button>
            )}
            {createdCanvas && (
              <a
                href={`/notes?canvasId=${createdCanvas.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold hover:opacity-90"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                <span>{t("mapOpenCanvas")}</span>
                <ArrowUpRight className="h-3 w-3" />
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                setAiUndoCode(null);
                setCreatedCanvas(null);
                setStatusMsg(null);
                setActionError(null);
              }}
              className="p-0.5 cursor-pointer opacity-60 hover:opacity-100"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}

      {/* Node Contextual Action Bar */}
      {selectedNode && !occlusionMode && !showSource && (
        <MermaidNodeActionBar
          node={selectedNode}
          locale={locale}
          t={t}
          canEditTree={canEditTree}
          aiBusy={aiBusy}
          onRenameNode={(nodeId, nextLabel) =>
            applyTreeUpdate((tree) => renameMindmapNode(tree, nodeId, nextLabel))
          }
          onAddChildNode={(parentId, childLabel) =>
            applyTreeUpdate((tree) =>
              addChildMindmapNode(tree, parentId, childLabel)
            )
          }
          onDeleteNode={(nodeId) =>
            applyTreeUpdate((tree) => deleteMindmapNode(tree, nodeId))
          }
          onAiExpandNode={
            onChangeCode
              ? (label) =>
                  void runMermaidAi("expand_mermaid_node", { nodeLabel: label })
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
                    locale === "vi"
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
                    locale === "vi"
                      ? `Giải thích vai trò & cơ chế của "${label}":`
                      : `Explain the role and mechanism of "${label}":`,
                    "",
                    unitIdx || defaultUnitIndex
                  )
              : undefined
          }
          onClose={() => {
            setSelectedNode(null);
            setSelectedDomId(null);
          }}
        />
      )}

      {/* Unified Interactive Mermaid Canvas */}
      <div className={isFullscreen ? "flex-1 min-h-0 flex flex-col p-3" : "p-2.5"}>
        {showSource ? (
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
              (locale === "vi"
                ? "Không có mã sơ đồ Mermaid."
                : "No Mermaid diagram available.")}
          </p>
        ) : rendering && !svg ? (
          <div
            className="flex h-44 items-center justify-center gap-2 text-xs"
            style={{ color: "var(--text-muted)" }}
          >
            <Loader2
              className="h-4 w-4 animate-spin"
              style={{ color: "var(--accent)" }}
            />
            <span>{locale === "vi" ? "Đang vẽ sơ đồ..." : "Rendering..."}</span>
          </div>
        ) : error ? (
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
                <span className="truncate">{error}</span>
              </div>
              {canRepair && (
                <button
                  type="button"
                  disabled={isRepairBusy}
                  onClick={() => handleRepairError(error)}
                  className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold cursor-pointer shrink-0 disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--danger)",
                    color: "var(--danger)",
                  }}
                >
                  {isRepairBusy ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Wrench className="h-3 w-3" />
                  )}
                  <span>{t("mapAiRepair")}</span>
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
        ) : scopedSvg ? (
          <MermaidInteractiveStage
            svg={scopedSvg}
            diagramKey={`${code}::${theme}`}
            locale={locale}
            t={t}
            occlusionMode={occlusionMode}
            selectedLabel={selectedNode?.label ?? null}
            selectedDomId={selectedDomId}
            searchQuery={searchQuery}
            stageClassName={isFullscreen ? "flex-1 min-h-[420px]" : stageClassName}
            onNodeClick={handleStageNodeClick}
            onSearchMatchCountChange={setSearchMatches}
          />
        ) : (
          <div className="h-32" />
        )}
      </div>
    </div>
  );

  return (
    <>
      <div ref={wrapperRef} data-pw-no-decorate="true">
        {fullscreen ? (
          <div
            className={`${compactMargin ? "" : "my-4"} flex items-center justify-center rounded-xl border font-sans not-prose text-xs ${stageClassName}`}
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            <span>
              {locale === "vi"
                ? "Đang xem sơ đồ ở chế độ toàn màn hình..."
                : "Viewing diagram in fullscreen..."}
            </span>
          </div>
        ) : (
          renderSurface(false)
        )}
      </div>

      {fullscreen && (
        <div
          data-pw-no-decorate="true"
          className="fixed inset-0 z-50 flex flex-col p-3 sm:p-6 backdrop-blur-xs"
          style={{ backgroundColor: "rgba(0,0,0,0.72)" }}
          onClick={() => setFullscreen(false)}
        >
          <div
            className="mx-auto flex h-full w-full max-w-7xl flex-col rounded-2xl border overflow-hidden shadow-2xl"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {renderSurface(true)}
          </div>
        </div>
      )}
    </>
  );
});
