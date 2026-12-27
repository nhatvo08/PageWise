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
  findMindmapNodeByMatch,
  parseMermaidToTree,
} from "@/lib/mindmap/mindmap-parser";
import {
  buildOccludedMermaid,
  detectFlowchartDirection,
  serializeTreeToMermaid,
  toggleFlowchartDirection,
} from "@/lib/mindmap/mindmap-tree-ops";
import { getCachedMermaidSvg } from "./mermaid-queue";
import type { MermaidNodeClickInfo } from "./MermaidInteractiveStage";
import type { SelectedMapNode } from "./MermaidNodeActionBar";
import {
  detectDiagramType,
  formatDiagramBadge,
} from "./mermaid-format-helpers";
import {
  useMermaidActions,
  useMermaidRenderEffect,
} from "./useMermaidBlockHelpers";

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

function resolveClickedMapNode(
  parsedTree: ReturnType<typeof parseMermaidToTree>,
  domId: string | null,
  rawText: string
): SelectedMapNode {
  const matched = findMindmapNodeByMatch(parsedTree, {
    domId,
    rawLabel: rawText,
  });
  if (matched) {
    return {
      id: matched.id,
      label: matched.label,
      level: matched.level,
      unitIndex: matched.unitIndex ?? null,
    };
  }
  return {
    id: null,
    label: rawText.replace(/^✓\s*/, ""),
    level: 1,
    unitIndex: null,
  };
}

function useMermaidUiState(code: string) {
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

  useEffect(() => {
    setOcclusionMode(false);
    setRevealedMasks(new Set());
    setSelectedNode(null);
    setSelectedDomId(null);
    setSearchQuery("");
  }, [code]);

  return {
    occlusionMode,
    setOcclusionMode,
    revealedMasks,
    setRevealedMasks,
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
    setCopiedCode,
  };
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
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const ui = useMermaidUiState(code);

  const rawInstanceId = useId();
  const instanceScope = useMemo(
    () => rawInstanceId.replace(/[^a-zA-Z0-9_-]/g, "") || "inst",
    [rawInstanceId]
  );

  const diagramType = detectDiagramType(code);
  const diagramBadge = formatDiagramBadge(diagramType);

  const { codeToRender, totalMasks } = useMemo(() => {
    if (!ui.occlusionMode || !code.trim()) {
      return { codeToRender: code, totalMasks: 0 };
    }
    const { occludedCode, totalMasks: count } = buildOccludedMermaid(
      code,
      ui.revealedMasks
    );
    return { codeToRender: occludedCode, totalMasks: count };
  }, [code, ui.occlusionMode, ui.revealedMasks]);

  const canOcclude = useMemo(
    () => Boolean(code.trim() && buildOccludedMermaid(code, new Set()).totalMasks > 0),
    [code]
  );

  const { svg, error, rendering } = useMermaidRenderEffect({
    wrapperRef,
    codeToRender,
    theme,
    initialSvg: getCachedMermaidSvg(code, theme) || "",
  });

  const scopedSvg = useMemo(() => {
    if (!svg) return "";
    return svg.replace(
      /\bpw_mmd_\d+(?:_\d+)?/g,
      (match) => `${match}_${instanceScope}`
    );
  }, [svg, instanceScope]);

  const actions = useMermaidActions({
    code,
    theme,
    locale,
    diagramType,
    svg,
    occlusionMode: ui.occlusionMode,
    parsedTree,
    documentId,
    noteTitle,
    noteContent,
    onChangeCode,
    onRepairMermaid,
    onOpenCanvas,
    imageCopiedLabel: t("mapImageCopied"),
  });

  const applyTreeUpdate = (
    updater: (
      tree: NonNullable<typeof parsedTree>
    ) => NonNullable<typeof parsedTree>
  ) => {
    if (!parsedTree || !onChangeCode) return;
    const nextTree = updater(parsedTree);
    if (nextTree === parsedTree) return;
    onChangeCode(serializeTreeToMermaid(nextTree, detectFlowchartDirection(code)));
  };

  const handleToggleDirection = () => {
    if (!onChangeCode) return;
    const next = toggleFlowchartDirection(code);
    if (next !== code) {
      onChangeCode(next);
      ui.setOcclusionMode(false);
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(code)?.catch(() => {});
    ui.setCopiedCode(true);
    setTimeout(() => ui.setCopiedCode(false), 1600);
  };

  const {
    occlusionMode,
    setRevealedMasks,
    setSelectedNode,
    setSelectedDomId,
  } = ui;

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
      setSelectedDomId(domId);
      setSelectedNode(resolveClickedMapNode(parsedTree, domId, rawText));
    },
    [occlusionMode, parsedTree, setRevealedMasks, setSelectedDomId, setSelectedNode]
  );

  return {
    theme,
    locale,
    t,
    wrapperRef,
    canTreeActions: Boolean(parsedTree),
    canEditTree: Boolean(parsedTree && onChangeCode),
    canOcclude,
    canRepair: Boolean(onRepairMermaid || onChangeCode),
    isRepairBusy: actions.aiBusy || repairing,
    diagramBadge,
    svg,
    scopedSvg,
    error,
    rendering,
    totalMasks,
    ...ui,
    ...actions,
    applyTreeUpdate,
    handleToggleDirection,
    handleCopyCode,
    handleStageNodeClick,
  };
}
