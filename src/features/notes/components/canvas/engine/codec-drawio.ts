import type { JsonCanvasNode } from "@/contracts";
import {
  importDrawioXmlToCanvas,
  type DrawioImportResult,
} from "../canvas-drawio-interop";
import { decodeDrawioInlineStencilAsync } from "../shapes/drawio-stencil-compiler";

/**
 * Inflate a base64-encoded raw-deflate payload produced by app.diagrams.net
 * using native Web/Node `DecompressionStream("deflate-raw")` (zero extra deps).
 */
async function inflateDrawioDiagramPayload(base64: string): Promise<string> {
  const clean = base64.replace(/\s+/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const stream = new DecompressionStream("deflate-raw");
  const inflated = await new Response(new Blob([bytes]).stream().pipeThrough(stream)).text();
  try {
    return decodeURIComponent(inflated);
  } catch {
    return inflated;
  }
}

/**
 * Expand all compressed `<diagram>...</diagram>` bodies inside an `.drawio`
 * `<mxfile>` XML document into readable uncompressed `<mxGraphModel>` XML.
 */
export async function decompressDrawioXmlAsync(xml: string): Promise<string> {
  const diagramRe = /<diagram\b([^>]*)>([\s\S]*?)<\/diagram>/gi;
  const matches = Array.from(xml.matchAll(diagramRe));
  if (matches.length === 0) return xml;

  let out = xml;
  for (const m of matches) {
    const full = m[0];
    const attrs = m[1];
    const inner = m[2].trim();
    if (inner.includes("<mxGraphModel") || inner.includes("<mxCell")) continue;
    try {
      const inflated = await inflateDrawioDiagramPayload(inner);
      if (inflated.includes("<mxGraphModel") || inflated.includes("<mxCell")) {
        out = out.replace(full, () => `<diagram${attrs}>${inflated}</diagram>`);
        continue;
      }
    } catch {
      // Abort the whole import so an unreadable page is never silently discarded.
    }
    throw new Error("Unreadable draw.io diagram");
  }
  return out;
}

async function hydrateInlineStencils(nodes: JsonCanvasNode[]): Promise<JsonCanvasNode[]> {
  const out: JsonCanvasNode[] = [];
  for (const n of nodes) {
    const b64 = n.pwData?._drawioStencilB64;
    if (!b64) {
      out.push(n);
      continue;
    }
    const restData = { ...n.pwData };
    delete restData._drawioStencilB64;
    const compiled = await decodeDrawioInlineStencilAsync(b64, n.text || n.label || "Draw.io Stencil");
    out.push({
      ...n,
      pwData: Object.keys(restData).length > 0 ? restData : undefined,
      ...(compiled
        ? {
            pwCustomStencil: {
              viewBox: compiled.viewBox,
              name: compiled.labelEn,
              primitives: compiled.primitives,
              anchors: compiled.anchors,
              keepAspect: compiled.keepAspect,
            },
          }
        : {}),
    });
  }
  return out;
}

/**
 * Import BOTH uncompressed and default deflated `.drawio` XML files cleanly,
 * also decoding inline `shape=stencil(<base64>)` vector stencils.
 */
export async function importDrawioXmlAutoAsync(
  xml: string,
  idPrefix = `dio_${Date.now().toString(36)}`
): Promise<DrawioImportResult> {
  const expanded = await decompressDrawioXmlAsync(xml);
  const res = importDrawioXmlToCanvas(expanded, idPrefix);
  res.data.nodes = await hydrateInlineStencils(res.data.nodes);
  if (res.data.pwPages) {
    res.data.pwPages = await Promise.all(
      res.data.pwPages.map(async (p) => ({
        ...p,
        nodes: await hydrateInlineStencils(p.nodes),
      }))
    );
  }
  return res;
}
