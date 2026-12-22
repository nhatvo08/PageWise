import { useCallback } from "react";
import type { JsonCanvasData } from "@/contracts";
import { jsonCanvasDataSchema } from "../../schemas";
import { parseMermaidToCanvas } from "./canvas-mermaid";
import { mergeDrawio } from "./engine/merge-drawio";
import { getActivePageView } from "./canvas-pages";
import { importDrawioXmlAutoAsync } from "./engine/codec-drawio";
import { importCsvToCanvas, importPlantUmlToCanvas, importSqlDdlToCanvas } from "./engine/codec-importers";
import { extractMetadataFromSvg } from "./engine/export-html";
import { extractMetadataFromPng } from "./engine/png-metadata";
import { makeCanvasId } from "./canvas-prefs";
import { getShapePackStorage, parseShapePackImport, syncRuntimeShapePacks } from "./shapes";
import type { useCanvasController } from "./useCanvasController";

interface UseCanvasImportArgs {
  onUploadImageFile: (file: File, pos?: { x: number; y: number; }) => void;
  showToast: (msg: string) => void;
  locale: 'vi' | 'en';
  ctrl: ReturnType<typeof useCanvasController>;
  t: (key: "canvasDrawioInvalid") => string;
}

export function useCanvasImport({ onUploadImageFile, showToast, locale, ctrl, t }: UseCanvasImportArgs) {
  const handleImportFile = async (file: File) => {
    try {
      const name = file.name.toLowerCase();

      // 1. Lossless PNG (.drawio.png / .png with embedded PageWise metadata)
      if (name.endsWith(".png")) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const embedded = extractMetadataFromPng(bytes);
        if (!embedded) {
          onUploadImageFile(file);
          return;
        }
        const parsed = jsonCanvasDataSchema.safeParse(embedded);
        if (!parsed.success) {
          showToast(locale === "vi" ? "Dữ liệu Canvas trong PNG không hợp lệ" : "Invalid Canvas metadata in PNG");
          return;
        }
        ctrl.mutateRawData(() => parsed.data);
        setTimeout(() => ctrl.fitView(), 40);
        showToast(locale === "vi" ? "Đã khôi phục Canvas từ PNG" : "Restored Canvas from PNG");
        return;
      }

      const text = await file.text();

      // 2. Lossless SVG (.drawio.svg / .svg with embedded PageWise metadata)
      if (name.endsWith(".svg")) {
        const embedded = extractMetadataFromSvg(text);
        if (!embedded) {
          showToast(
            locale === "vi"
              ? "SVG này không chứa dữ liệu PageWise để khôi phục"
              : "This SVG has no embedded PageWise Canvas data"
          );
          return;
        }
        const parsed = jsonCanvasDataSchema.safeParse(embedded);
        if (!parsed.success) {
          showToast(locale === "vi" ? "Dữ liệu Canvas trong SVG không hợp lệ" : "Invalid Canvas metadata in SVG");
          return;
        }
        ctrl.mutateRawData(() => parsed.data);
        setTimeout(() => ctrl.fitView(), 40);
        showToast(locale === "vi" ? "Đã khôi phục Canvas từ SVG" : "Restored Canvas from SVG");
        return;
      }

      // 3. Draw.io XML (single & multi-page, compressed & uncompressed)
      if (/\.(drawio|xml)$/.test(name)) {
        const prefix = makeCanvasId("dio");
        const res = await importDrawioXmlAutoAsync(text, prefix);
        if (res.data.nodes.length === 0 && (res.data.pwPages?.length ?? 0) === 0) {
          showToast(
            res.warnings[0] ||
              (locale === "vi" ? "File .drawio trống hoặc không hợp lệ" : "Empty or invalid .drawio file")
          );
          return;
        }
        const next = mergeDrawio(ctrl.rawLatestRef.current, res.data, prefix);
        if (!jsonCanvasDataSchema.safeParse(next).success) {
          showToast(t("canvasDrawioInvalid"));
          return;
        }
        ctrl.clearSelection();
        ctrl.mutateRawData(() => next);
        const active = getActivePageView(next);
        ctrl.setActiveLayerId(active.pwLayers?.[0]?.id || "layer_default");
        setTimeout(() => ctrl.fitView(res.data.nodes), 40);
        if (res.data.pwPages?.length) {
          showToast(
            locale === "vi"
              ? `Đã nhập ${res.data.pwPages.length + 1} trang từ .drawio`
              : `Imported ${res.data.pwPages.length + 1} pages from .drawio`
          );
          return;
        }
        showToast(
          locale === "vi"
            ? `Đã nhập ${res.data.nodes.length} đối tượng từ .drawio`
            : `Imported ${res.data.nodes.length} items from .drawio`
        );
        return;
      }

      // 4. Direct text-to-diagram file imports (.sql / .csv / .puml / .mmd)
      const insertImported = (imported: Pick<JsonCanvasData, "nodes" | "edges">, label: string) => {
        if (imported.nodes.length === 0) {
          showToast(locale === "vi" ? `Không tìm thấy sơ đồ hợp lệ trong file ${label}` : `No valid diagram found in ${label} file`);
          return;
        }
        const stamped = imported.nodes.map((n) => ({
          ...n,
          pwLayerId: n.pwLayerId || ctrl.activeLayerId,
        }));
        ctrl.mutateData((prev) => ({
          ...prev,
          nodes: [...prev.nodes, ...stamped],
          edges: [...prev.edges, ...imported.edges],
        }));
        ctrl.setSelectedNodeIds(new Set(stamped.map((n) => n.id)));
        setTimeout(() => ctrl.fitView(stamped), 40);
        showToast(
          locale === "vi"
            ? `Đã nhập ${stamped.length} đối tượng từ ${label}`
            : `Imported ${stamped.length} items from ${label}`
        );
      };

      if (name.endsWith(".sql")) {
        insertImported(importSqlDdlToCanvas(text, ctrl.getViewportCenter(), makeCanvasId), "SQL");
        return;
      }
      if (name.endsWith(".csv")) {
        insertImported(importCsvToCanvas(text, ctrl.getViewportCenter(), makeCanvasId), "CSV");
        return;
      }
      if (name.endsWith(".puml") || name.endsWith(".plantuml")) {
        insertImported(importPlantUmlToCanvas(text, ctrl.getViewportCenter(), makeCanvasId), "PlantUML");
        return;
      }
      if (name.endsWith(".mmd") || name.endsWith(".mermaid")) {
        const res = parseMermaidToCanvas(text, ctrl.getViewportCenter(), makeCanvasId);
        insertImported(res.data, "Mermaid");
        return;
      }

      // 5. PageWise Shape Pack (.json) OR JSON Canvas (.canvas / .json)
      const rawJson = JSON.parse(text);
      if (
        rawJson &&
        typeof rawJson === "object" &&
        (rawJson as { format?: string }).format === "pagewise-shape-pack"
      ) {
        const { result, error } = parseShapePackImport(text, file.name);
        if (!result) {
          showToast(
            error ||
              (locale === "vi" ? "Shape Pack không hợp lệ" : "Invalid Shape Pack file")
          );
          return;
        }
        const storage = getShapePackStorage();
        const existing = await Promise.resolve(storage.loadPacks());
        const idx = existing.findIndex((p) => p.id === result.pack.id);
        const nextPacks =
          idx >= 0
            ? existing.map((p, i) => (i === idx ? result.pack : p))
            : [result.pack, ...existing];
        await Promise.resolve(storage.savePacks(nextPacks));
        syncRuntimeShapePacks(nextPacks);
        showToast(
          locale === "vi"
            ? `Đã cài Shape Pack "${result.pack.name}" (${result.pack.shapes.length} khối)`
            : `Installed Shape Pack "${result.pack.name}" (${result.pack.shapes.length} shapes)`
        );
        return;
      }

      const parsed = jsonCanvasDataSchema.safeParse(rawJson);
      if (!parsed.success) {
        showToast(locale === "vi" ? "File Canvas không hợp lệ" : "Invalid Canvas file");
        return;
      }
      ctrl.mutateRawData(() => parsed.data);
      setTimeout(() => ctrl.fitView(), 40);
      showToast(locale === "vi" ? "Đã nhập Canvas thành công" : "Imported Canvas");
    } catch {
      showToast(locale === "vi" ? "Không thể đọc file nhập" : "Failed to read file");
    }
  };

  const handleImportMermaid = useCallback(
    (imported: Pick<JsonCanvasData, "nodes" | "edges">) => {
      const stamped = imported.nodes.map((n) => ({
        ...n,
        pwLayerId: n.pwLayerId || ctrl.activeLayerId,
      }));
      ctrl.mutateData((prev) => ({
        ...prev,
        nodes: [...prev.nodes, ...stamped],
        edges: [...prev.edges, ...imported.edges],
      }));
      ctrl.setSelectedNodeIds(new Set(stamped.map((n) => n.id)));
      setTimeout(() => ctrl.fitView(stamped), 40);
    },
    [ctrl]
  );

  return { handleImportFile, handleImportMermaid };
}
