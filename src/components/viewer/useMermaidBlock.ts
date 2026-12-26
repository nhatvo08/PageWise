"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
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
  buildOccludedMermaid,
  convertTreeToJsonCanvas,
  detectFlowchartDirection,
  findMindmapNodeByMatch,
  parseMermaidToTree,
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
import type { MermaidNodeClickInfo } from "./MermaidInteractiveStage";
import type { SelectedMapNode } from "./MermaidNodeActionBar";
import {
  detectDiagramType,
  formatDiagramBadge,
} from "./mermaid-format-helpers";

export interface UseMermaidBlockOptions {
  code: string;
  themeOverride?: ThemeMode;
  localeOverride?: Locale;
  documentId?: string | null;
  noteTitle?: string;
  noteContent?: string;
  repairing?: boolean;
  onRepairMermaid?: (errorMessage: string) => void;
  onChangeCode?: (nextCode: string) => void;
  onOpenCanvas?: (canvas: NoteCanvasItem) => void;
}

export function useMermaidBlock({
  code,
  themeOverride,
  localeOverride,
  documentId = null,
  noteTitle = "",
  noteContent = "",
  repairing = false,
  onRepairMermaid,
  onChangeCode,
  onOpenCanvas,
}: UseMermaidBlockOptions) {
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

  useEffect(() => {
    setOcclusionMode(false);
    setRevealedMasks(new Set());
    setSelectedNode(null);
    setSelectedDomId(null);
    setSearchQuery("");
  }, [code]);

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
    const timer = window.setTimeout(() => {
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
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [inView, codeToRender, theme]);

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

  return {
    theme,
    locale,
    t,
    wrapperRef,
    canTreeActions,
    canEditTree,
    canOcclude,
    canRepair,
    isRepairBusy,
    diagramBadge,
    svg,
    scopedSvg,
    error,
    rendering,
    occlusionMode,
    setOcclusionMode,
    revealedMasks,
    setRevealedMasks,
    totalMasks,
    selectedNode,
    setSelectedNode,
    selectedDomId,
    setSelectedDomId,
    searchOpen,
    setSearchOpen,
    searchQuery,
    setSearchQuery,
    searchMatches,
    setSearchMatches,
    showSource,
    setShowSource,
    fullscreen,
    setFullscreen,
    copiedCode,
    aiBusy,
    exportBusy,
    aiUndoCode,
    setAiUndoCode,
    createdCanvas,
    setCreatedCanvas,
    statusMsg,
    setStatusMsg,
    actionError,
    setActionError,
    applyTreeUpdate,
    handleToggleDirection,
    runMermaidAi,
    handleRepairError,
    handleDownloadSvg,
    handleDownloadPng,
    handleCopyImage,
    handleExportCanvas,
    handleCopyCode,
    handleStageNodeClick,
  };
}
