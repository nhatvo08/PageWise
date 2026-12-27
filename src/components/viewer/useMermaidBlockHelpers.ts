"use client";

import { useEffect, useState, type RefObject } from "react";
import type { ThemeMode } from "@/components/providers/AppProvider";
import type { Locale } from "@/lib/i18n/translations";
import type { NoteCanvasItem } from "@/contracts";
import type { MindmapTreeNode } from "@/lib/mindmap/mindmap-parser";
import { convertTreeToJsonCanvas } from "@/lib/mindmap/mindmap-tree-ops";
import { getCachedMermaidSvg, renderMermaidQueued } from "./mermaid-queue";
import {
  copyPngBlobToClipboard,
  downloadBlobFile,
  renderSvgMarkupToPngBlob,
} from "./svg-export";

export function useMermaidRenderEffect({
  wrapperRef,
  codeToRender,
  theme,
  initialSvg,
}: {
  wrapperRef: RefObject<HTMLDivElement | null>;
  codeToRender: string;
  theme: ThemeMode;
  initialSvg: string;
}) {
  const [inView, setInView] = useState(false);
  const [svg, setSvg] = useState<string>(initialSvg);
  const [error, setError] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);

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
  }, [wrapperRef]);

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

  return { svg, error, rendering };
}

async function postMermaidAiAction({
  action,
  documentId,
  noteTitle,
  noteContent,
  code,
  locale,
  extra,
}: {
  action: "expand_mermaid_node" | "simplify_mermaid" | "repair_mermaid";
  documentId: string | null;
  noteTitle: string;
  noteContent: string;
  code: string;
  locale: Locale;
  extra?: { nodeLabel?: string; errorMessage?: string };
}): Promise<string | null> {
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
  return typeof data.mermaidCode === "string" && data.mermaidCode.trim()
    ? data.mermaidCode.trim()
    : null;
}

async function resolveCleanSvgMarkup(
  svg: string,
  occlusionMode: boolean,
  code: string,
  theme: ThemeMode
): Promise<string> {
  if (svg && !occlusionMode) return svg;
  const cached = getCachedMermaidSvg(code, theme);
  if (cached) return cached;
  return renderMermaidQueued(code, theme);
}

async function exportMermaidCanvasRequest({
  parsedTree,
  documentId,
  noteTitle,
}: {
  parsedTree: MindmapTreeNode;
  documentId: string | null;
  noteTitle: string;
}): Promise<NoteCanvasItem | undefined> {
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
  return payload.canvas as NoteCanvasItem | undefined;
}

export function useMermaidActions({
  code,
  theme,
  locale,
  diagramType,
  svg,
  occlusionMode,
  parsedTree,
  documentId,
  noteTitle,
  noteContent,
  onChangeCode,
  onRepairMermaid,
  onOpenCanvas,
  imageCopiedLabel,
}: {
  code: string;
  theme: ThemeMode;
  locale: Locale;
  diagramType: string;
  svg: string;
  occlusionMode: boolean;
  parsedTree: MindmapTreeNode | null;
  documentId: string | null;
  noteTitle: string;
  noteContent: string;
  onChangeCode?: (nextCode: string) => void;
  onRepairMermaid?: (errorMessage: string) => void;
  onOpenCanvas?: (canvas: NoteCanvasItem) => void;
  imageCopiedLabel: string;
}) {
  const [aiBusy, setAiBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [aiUndoCode, setAiUndoCode] = useState<string | null>(null);
  const [createdCanvas, setCreatedCanvas] = useState<NoteCanvasItem | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const flashStatus = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg((cur) => (cur === msg ? null : cur)), 2400);
  };

  const runWithExportState = async (
    fallbackMsg: string,
    fn: () => Promise<void>
  ) => {
    setExportBusy(true);
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : fallbackMsg);
    } finally {
      setExportBusy(false);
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
      const nextCode = await postMermaidAiAction({
        action,
        documentId,
        noteTitle,
        noteContent,
        code,
        locale,
        extra,
      });
      if (nextCode) {
        setAiUndoCode(code);
        onChangeCode(nextCode);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "AI action failed");
    } finally {
      setAiBusy(false);
    }
  };

  const handleRepairError = (errMsg: string) => {
    if (onRepairMermaid) onRepairMermaid(errMsg);
    else if (onChangeCode) void runMermaidAi("repair_mermaid", { errorMessage: errMsg });
  };

  const handleDownloadSvg = () =>
    runWithExportState("SVG export failed", async () => {
      const markup = await resolveCleanSvgMarkup(svg, occlusionMode, code, theme);
      const blob = new Blob([markup], { type: "image/svg+xml;charset=utf-8" });
      downloadBlobFile(blob, `pagewise_${diagramType}.svg`);
    });

  const handleDownloadPng = () =>
    runWithExportState("PNG export failed", async () => {
      const markup = await resolveCleanSvgMarkup(svg, occlusionMode, code, theme);
      const blob = await renderSvgMarkupToPngBlob(markup, theme, 2);
      downloadBlobFile(blob, `pagewise_${diagramType}.png`);
    });

  const handleCopyImage = () =>
    runWithExportState("Copy image failed", async () => {
      const markup = await resolveCleanSvgMarkup(svg, occlusionMode, code, theme);
      const blob = await renderSvgMarkupToPngBlob(markup, theme, 2);
      const ok = await copyPngBlobToClipboard(blob);
      if (ok) flashStatus(imageCopiedLabel);
      else downloadBlobFile(blob, `pagewise_${diagramType}.png`);
    });

  const handleExportCanvas = async () => {
    if (!parsedTree || exportBusy) return;
    await runWithExportState("Canvas export failed", async () => {
      const created = await exportMermaidCanvasRequest({
        parsedTree,
        documentId,
        noteTitle,
      });
      if (!created) return;
      if (onOpenCanvas) onOpenCanvas(created);
      else setCreatedCanvas(created);
    });
  };

  return {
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
    runMermaidAi,
    handleRepairError,
    handleDownloadSvg,
    handleDownloadPng,
    handleCopyImage,
    handleExportCanvas,
  };
}
