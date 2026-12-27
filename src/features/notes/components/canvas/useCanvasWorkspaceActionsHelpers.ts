import { useCallback } from "react";
import type {
  CanvasArrowHead, CanvasShapeType, JsonCanvasData, JsonCanvasEdge, JsonCanvasNode, NoteItem,
} from "@/contracts";
import { createNoteApi } from "../../api";
import { exportCanvasToDrawioXml } from "./canvas-drawio-interop";
import { buildInteractiveHtmlViewer, embedMetadataInSvg } from "./engine/export-html";
import { exportSvgToEmbeddedPngBlob } from "./engine/png-metadata";
import { getCollapsedHiddenNodeIds } from "./engine/container";
import { isHiddenByTags } from "./engine/tags";
import { canvasToMarkdownOutline, downloadCanvasPng, triggerBlobDownload } from "./canvas-export";
import { canvasToSvgStringV2, printCanvasToPdf } from "./canvas-export-v2";
import { computeNodesBounds } from "./canvas-geometry";
import { isNodeEffectivelyVisible } from "./canvas-layers";
import { layoutHierarchicalTree } from "./canvas-layout";
import { makeCanvasId } from "./canvas-prefs";
import type { AiDiagramGeneratedPayload } from "./CanvasAiPopover";
import type { CanvasController } from "./useCanvasController";

interface CanvasExportOptions {
  ctrl: CanvasController;
  folderId: string | null;
  locale: "vi" | "en";
  noteMap: Map<string, NoteItem>;
  showToast: (msg: string) => void;
  onNoteCreated?: (note: NoteItem) => void;
}

function isDarkTheme(): boolean {
  if (typeof document === "undefined") return false;
  const theme = document.documentElement.getAttribute("data-theme");
  if (theme) return theme === "dark";
  return document.documentElement.classList.contains("dark");
}

function buildAllPageSvgs(
  rawData: JsonCanvasData,
  noteMap: Map<string, NoteItem>,
  canvasTitle: string
) {
  return [
    {
      id: rawData.pwPageMeta?.id || "page_1",
      title: rawData.pwPageMeta?.title || "Page 1",
      svg: canvasToSvgStringV2(rawData, noteMap, { isDark: false, canvasTitle }),
    },
    ...(rawData.pwPages || []).map((p) => ({
      id: p.id,
      title: p.title,
      svg: canvasToSvgStringV2(
        {
          nodes: p.nodes,
          edges: p.edges,
          pwLayers: p.layers,
          pwDiagram: p.diagram ?? rawData.pwDiagram,
          pwPageMeta: { id: p.id, title: p.title },
          pwHiddenTags: rawData.pwHiddenTags,
          pwAdaptiveColors: rawData.pwAdaptiveColors,
        },
        noteMap,
        { isDark: false, canvasTitle }
      ),
    })),
  ];
}

async function exportCanvasAsPng(
  ctrl: CanvasController,
  noteMap: Map<string, NoteItem>,
  safeFileBase: string,
  locale: "vi" | "en",
  showToast: (msg: string) => void
) {
  const svg = canvasToSvgStringV2(ctrl.data, noteMap, {
    isDark: isDarkTheme(),
    canvasTitle: ctrl.title || "Canvas",
  });
  const collapsed = getCollapsedHiddenNodeIds(ctrl.data.nodes);
  const hiddenTags = new Set(ctrl.data.pwHiddenTags ?? []);
  const visible = ctrl.data.nodes.filter(
    (n) =>
      isNodeEffectivelyVisible(n, ctrl.layerLookup.hiddenLayerIds) &&
      !collapsed.has(n.id) &&
      !isHiddenByTags(n, hiddenTags)
  );
  const bounds = computeNodesBounds(visible) || {
    x: 0,
    y: 0,
    width: 960,
    height: 640,
  };
  const w = Math.max(400, Math.round(bounds.width + 96));
  const h = Math.max(300, Math.round(bounds.height + 96));
  try {
    const pngBlob = await exportSvgToEmbeddedPngBlob(svg, w, h, ctrl.rawData, 2);
    const url = URL.createObjectURL(pngBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${safeFileBase}.drawio.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    try {
      await downloadCanvasPng(svg, w, h, `${safeFileBase}.png`);
    } catch {
      showToast(locale === "vi" ? "Xuất PNG thất bại" : "PNG export failed");
    }
  }
}

export function useCanvasExportActions({
  ctrl,
  folderId,
  locale,
  noteMap,
  showToast,
  onNoteCreated,
}: CanvasExportOptions) {
  const safeFileBase =
    (ctrl.title || "canvas").replace(/[\\/:*?"<>|]+/g, "_").trim() || "canvas";

  const handleExportJson = () => {
    triggerBlobDownload(
      JSON.stringify(ctrl.rawData, null, 2),
      `${safeFileBase}.canvas`,
      "application/json"
    );
  };

  const handleExportMarkdown = () => {
    const md = canvasToMarkdownOutline(ctrl.title, ctrl.data, noteMap);
    triggerBlobDownload(md, `${safeFileBase}.md`, "text/markdown;charset=utf-8");
  };

  const handleExportToVaultNote = async () => {
    const md = canvasToMarkdownOutline(ctrl.title, ctrl.data, noteMap);
    try {
      const { note } = await createNoteApi({
        title: `${ctrl.title || "Canvas"} (Outline)`,
        content: md,
        folderId,
      });
      onNoteCreated?.(note);
      showToast(locale === "vi" ? "Đã lưu ghi chú vào Vault" : "Saved to Vault Note");
    } catch {
      showToast(locale === "vi" ? "Không thể lưu ghi chú" : "Failed to save note");
    }
  };

  const handleSaveMermaidToNote = async (mermaidCode: string) => {
    try {
      const { note } = await createNoteApi({
        title: `${ctrl.title || "Canvas"} (Mermaid)`,
        content: `\`\`\`mermaid\n${mermaidCode}\n\`\`\``,
        folderId,
      });
      onNoteCreated?.(note);
      showToast(locale === "vi" ? "Đã lưu sơ đồ Mermaid vào Note" : "Saved Mermaid to Note");
    } catch {
      showToast(locale === "vi" ? "Không thể lưu ghi chú" : "Failed to save note");
    }
  };

  const handleExportSvg = () => {
    const rawSvg = canvasToSvgStringV2(ctrl.data, noteMap, {
      isDark: isDarkTheme(),
      canvasTitle: ctrl.title || "Canvas",
    });
    const svg = embedMetadataInSvg(rawSvg, ctrl.rawData);
    triggerBlobDownload(svg, `${safeFileBase}.drawio.svg`, "image/svg+xml;charset=utf-8");
  };

  const handleExportHtmlViewer = () => {
    const canvasTitle = ctrl.title || "Canvas";
    const pageSvgs = buildAllPageSvgs(ctrl.rawData, noteMap, canvasTitle);
    const html = buildInteractiveHtmlViewer(canvasTitle, pageSvgs, ctrl.rawData);
    triggerBlobDownload(html, `${safeFileBase}.html`, "text/html;charset=utf-8");
    showToast(
      locale === "vi"
        ? "Đã xuất HTML Viewer tương tác (mở độc lập trên mọi trình duyệt)"
        : "Exported standalone interactive HTML Viewer"
    );
  };

  const handleExportPng = () =>
    exportCanvasAsPng(ctrl, noteMap, safeFileBase, locale, showToast);

  const handleExportPdf = () => {
    const canvasTitle = ctrl.title || "Canvas";
    const svgs = buildAllPageSvgs(ctrl.rawData, noteMap, canvasTitle).map((p) => p.svg);
    printCanvasToPdf(svgs, canvasTitle);
  };

  const handleExportDrawio = () => {
    const xml = exportCanvasToDrawioXml(ctrl.rawData, ctrl.title || "Canvas");
    triggerBlobDownload(xml, `${safeFileBase}.drawio`, "application/xml;charset=utf-8");
    showToast(
      locale === "vi"
        ? "Đã xuất file .drawio (mở trực tiếp trên app.diagrams.net)"
        : "Exported .drawio XML (compatible with app.diagrams.net)"
    );
  };

  return {
    handleExportJson,
    handleExportMarkdown,
    handleExportToVaultNote,
    handleSaveMermaidToNote,
    handleExportSvg,
    handleExportHtmlViewer,
    handleExportPng,
    handleExportPdf,
    handleExportDrawio,
  };
}

function buildAiDiagramNodesAndEdges(
  payload: AiDiagramGeneratedPayload,
  center: { x: number; y: number },
  activeLayerId: string
) {
  const keyToId = new Map<string, string>();
  const rawNodes: JsonCanvasNode[] = payload.nodes.map((n) => {
    const id = makeCanvasId("aid");
    keyToId.set(n.key, id);
    const shape = (n.shape || "rounded") as CanvasShapeType;
    const hasRows = Boolean(n.tableRows && n.tableRows.length > 0);
    return {
      id,
      type: "text",
      x: center.x,
      y: center.y,
      width: hasRows ? 230 : shape === "diamond" ? 185 : 200,
      height: hasRows
        ? Math.max(120, 56 + (n.tableRows?.length ?? 0) * 22)
        : shape === "diamond"
          ? 125
          : 90,
      text: n.label,
      pwShape: shape,
      pwKind: "shape",
      pwTableRows: hasRows ? n.tableRows : undefined,
      pwLayerId: activeLayerId,
      pwStyle: {
        fill: n.fill || "#dbeafe",
        stroke: n.stroke || "#2563eb",
        textColor: "#0f172a",
        strokeWidth: 1.8,
        textAlign: "center",
      },
    };
  });
  const rawEdges: JsonCanvasEdge[] = payload.edges
    .map((e) => {
      const fromId = keyToId.get(e.from);
      const toId = keyToId.get(e.to);
      if (!fromId || !toId) return null;
      return {
        id: makeCanvasId("edge"),
        fromNode: fromId,
        toNode: toId,
        label: e.label || undefined,
        toEnd: "arrow" as const,
        pwPathStyle: "orthogonal" as const,
        pwRounded: true,
        pwLineStyle: e.dashed ? ("dashed" as const) : ("solid" as const),
        pwFromArrow: e.fromArrow as CanvasArrowHead | undefined,
        pwToArrow: e.toArrow as CanvasArrowHead | undefined,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return layoutHierarchicalTree(
    { nodes: rawNodes, edges: rawEdges },
    payload.direction || "TB"
  );
}

export function useCanvasAiResultActions(ctrl: CanvasController) {
  const handleAiSynthesizeResult = useCallback(
    (payload: { title: string; markdown: string; edgeLabel: string }) => {
      const selected = ctrl.data.nodes.filter((n) => ctrl.selectedNodeIds.has(n.id));
      const bounds = computeNodesBounds(selected);
      const x = bounds ? Math.round(bounds.x + bounds.width + 90) : 120;
      const y = bounds ? Math.round(bounds.y) : 120;
      const synthNode: JsonCanvasNode = {
        id: makeCanvasId("ai"),
        type: "text",
        x,
        y,
        width: 340,
        height: 220,
        color: "6",
        text: `## ${payload.title}\n\n${payload.markdown}`,
        pwLayerId: ctrl.activeLayerId,
      };
      const newEdges: JsonCanvasEdge[] = selected.map((src) => ({
        id: makeCanvasId("edge"),
        fromNode: src.id,
        fromSide: "right",
        toNode: synthNode.id,
        toSide: "left",
        toEnd: "arrow",
        label: payload.edgeLabel,
        pwPathStyle: "bezier",
      }));
      ctrl.mutateData((prev) => ({
        ...prev,
        nodes: [...prev.nodes, synthNode],
        edges: [...prev.edges, ...newEdges],
      }));
      ctrl.setSelectedNodeIds(new Set([synthNode.id]));
    },
    [ctrl]
  );

  const handleAiExpandResult = useCallback(
    (
      branches: Array<{
        title: string;
        markdown: string;
        edgeLabel?: string;
        color?: string;
      }>
    ) => {
      const selected = ctrl.data.nodes.filter((n) => ctrl.selectedNodeIds.has(n.id));
      const anchor = selected[0];
      const baseX = anchor ? anchor.x + anchor.width + 96 : 200;
      const baseY = anchor ? anchor.y - ((branches.length - 1) * 95) / 2 : 120;
      const created: JsonCanvasNode[] = branches.map((b, idx) => ({
        id: makeCanvasId("ai"),
        type: "text",
        x: Math.round(baseX),
        y: Math.round(baseY + idx * 175),
        width: 280,
        height: 150,
        color: b.color || "4",
        text: b.markdown,
        pwLayerId: ctrl.activeLayerId,
      }));
      const newEdges: JsonCanvasEdge[] = anchor
        ? created.map((n, idx) => ({
            id: makeCanvasId("edge"),
            fromNode: anchor.id,
            fromSide: "right",
            toNode: n.id,
            toSide: "left",
            toEnd: "arrow",
            label: branches[idx]?.edgeLabel || undefined,
            pwPathStyle: "bezier",
          }))
        : [];
      ctrl.mutateData((prev) => ({
        ...prev,
        nodes: [...prev.nodes, ...created],
        edges: [...prev.edges, ...newEdges],
      }));
      ctrl.setSelectedNodeIds(new Set(created.map((n) => n.id)));
    },
    [ctrl]
  );

  const handleAiDiagramResult = useCallback(
    (payload: AiDiagramGeneratedPayload) => {
      const laid = buildAiDiagramNodesAndEdges(
        payload,
        ctrl.getViewportCenter(),
        ctrl.activeLayerId
      );
      ctrl.mutateData((prev) => ({
        ...prev,
        nodes: [...prev.nodes, ...laid.nodes],
        edges: [...prev.edges, ...laid.edges],
      }));
      ctrl.setSelectedNodeIds(new Set(laid.nodes.map((n) => n.id)));
      setTimeout(() => ctrl.fitView(laid.nodes), 40);
    },
    [ctrl]
  );

  return {
    handleAiSynthesizeResult,
    handleAiExpandResult,
    handleAiDiagramResult,
  };
}
