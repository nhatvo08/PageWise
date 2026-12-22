"use client";

import type { ThemeMode } from "@/components/providers/AppProvider";

function getBackgroundForTheme(theme: ThemeMode): string {
  if (theme === "dark") return "#10131a";
  if (theme === "sepia") return "#fbf6eb";
  return "#fbfcfd";
}

function normalizeSvgForRaster(svgMarkup: string): {
  serialized: string;
  width: number;
  height: number;
} {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgMarkup, "image/svg+xml");
  const svgEl = doc.documentElement;
  if (!svgEl || svgEl.tagName.toLowerCase() !== "svg") {
    throw new Error("Invalid SVG markup");
  }

  let width = 0;
  let height = 0;
  const viewBox = svgEl.getAttribute("viewBox");
  if (viewBox) {
    const parts = viewBox
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      width = parts[2];
      height = parts[3];
    }
  }
  if (!width || !height) {
    const wAttr = parseFloat(svgEl.getAttribute("width") || "0");
    const hAttr = parseFloat(svgEl.getAttribute("height") || "0");
    width = wAttr > 0 ? wAttr : 960;
    height = hAttr > 0 ? hAttr : 540;
  }

  svgEl.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  svgEl.setAttribute("width", String(Math.ceil(width)));
  svgEl.setAttribute("height", String(Math.ceil(height)));

  const serialized = new XMLSerializer().serializeToString(svgEl);
  return { serialized, width: Math.ceil(width), height: Math.ceil(height) };
}

export async function renderSvgMarkupToPngBlob(
  svgMarkup: string,
  theme: ThemeMode,
  scale = 2
): Promise<Blob> {
  const { serialized, width, height } = normalizeSvgForRaster(svgMarkup);
  const pad = 24;
  const totalW = width + pad * 2;
  const totalH = height + pad * 2;
  const maxDim = Math.max(totalW, totalH, 1);
  const effectiveScale = Math.min(scale, 4800 / maxDim);
  const canvasW = Math.max(1, Math.round(totalW * effectiveScale));
  const canvasH = Math.max(1, Math.round(totalH * effectiveScale));
  const scaledPad = pad * effectiveScale;

  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Failed to rasterize SVG"));
    el.src = dataUrl;
  });

  const canvas = document.createElement("canvas");
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  ctx.fillStyle = getBackgroundForTheme(theme);
  ctx.fillRect(0, 0, canvasW, canvasH);
  ctx.drawImage(
    img,
    scaledPad,
    scaledPad,
    canvasW - scaledPad * 2,
    canvasH - scaledPad * 2
  );

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/png")
  );
  if (!blob) throw new Error("Failed to encode PNG");
  return blob;
}

export function downloadBlobFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyPngBlobToClipboard(blob: Blob): Promise<boolean> {
  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard?.write ||
    typeof ClipboardItem === "undefined"
  ) {
    return false;
  }
  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
  return true;
}
