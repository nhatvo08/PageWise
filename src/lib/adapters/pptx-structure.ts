import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import path from "path";
import { cleanHeadingTitle } from "./section-detector";

interface SlideShapeInfo {
  placeholderType: string;
  lines: string[];
  maxFontSize: number; // in points
  yPos: number;
}

export interface SlideRelationship {
  id: string;
  type: string;
  target: string;
}

export async function readSlideRelationships(zip: JSZip, slidePath: string, parser: XMLParser) {
  const dir = path.posix.dirname(slidePath);
  const part = zip.file(`${dir}/_rels/${path.posix.basename(slidePath)}.rels`);
  const result: SlideRelationship[] = [];
  if (!part) return result;
  try {
    const rels = parser.parse(await part.async("text"))?.Relationships?.Relationship;
    for (const rel of toArray(rels)) {
      const target = String(rel?.["@_Target"] ?? "").trim();
      if (!target || String(rel?.["@_TargetMode"]).toLowerCase() === "external") continue;
      const resolved = target.startsWith("/") ? path.posix.normalize(target.slice(1)) : path.posix.join(dir, target);
      if (!resolved.startsWith("ppt/")) continue;
      result.push({
        id: String(rel?.["@_Id"] ?? ""),
        type: String(rel?.["@_Type"] ?? "").split("/").pop()?.toLowerCase() ?? "",
        target: resolved,
      });
    }
  } catch {
    // Text and conventionally named notes are still usable without relationships.
  }
  return result;
}

export const IGNORED_PLACEHOLDERS = new Set(["sldNum", "dt", "ftr", "hdr"]);

export function toArray<T>(val: T | T[] | undefined): T[] {
  if (val == null) return [];
  return Array.isArray(val) ? val : [val];
}

function collectTextRunsWithSize(
  node: unknown,
  runs: string[],
  maxSzRef: { value: number }
): void {
  if (node == null || typeof node === "string" || typeof node === "number") return;
  if (Array.isArray(node)) {
    for (const item of node) collectTextRunsWithSize(item, runs, maxSzRef);
    return;
  }
  if (typeof node === "object") {
    const obj = node as Record<string, unknown>;
    if ("rPr" in obj && obj.rPr && typeof obj.rPr === "object") {
      const szRaw = (obj.rPr as Record<string, unknown>)["@_sz"];
      const sz = typeof szRaw === "string" || typeof szRaw === "number" ? Number(szRaw) : 0;
      if (sz > 0) maxSzRef.value = Math.max(maxSzRef.value, sz / 100);
    }
    const text = obj.t && typeof obj.t === "object"
      ? (obj.t as Record<string, unknown>)["#text"]
      : obj.t;
    if (typeof text === "string" || typeof text === "number") {
      runs.push(String(text));
    }
    if ("br" in obj) {
      runs.push("\n");
    }
    for (const [k, v] of Object.entries(obj)) {
      if (k !== "t" && k !== "br" && k !== "rPr" && !k.startsWith("@_")) {
        collectTextRunsWithSize(v, runs, maxSzRef);
      }
    }
  }
}

function extractParagraphLines(
  txBody: unknown
): { lines: string[]; maxFontSize: number } {
  const lines: string[] = [];
  const maxSzRef = { value: 0 };
  if (!txBody || typeof txBody !== "object") return { lines, maxFontSize: 0 };

  const obj = txBody as Record<string, unknown>;
  const paras = toArray(obj.p);
  for (const p of paras) {
    const runs: string[] = [];
    collectTextRunsWithSize(p, runs, maxSzRef);
    const line = runs.join("").trim();
    if (line) lines.push(line);
  }
  return { lines, maxFontSize: maxSzRef.value };
}

export function collectShapesFromTree(node: unknown, out: SlideShapeInfo[] = []): SlideShapeInfo[] {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const item of node) collectShapesFromTree(item, out);
    return out;
  }
  const obj = node as Record<string, unknown>;

  // Standard shapes (<p:sp>)
  if ("sp" in obj) {
    for (const sp of toArray(obj.sp)) {
      if (!sp || typeof sp !== "object") continue;
      const spObj = sp as Record<string, unknown>;
      const nvSpPr = spObj.nvSpPr as Record<string, unknown> | undefined;
      const nvPr = nvSpPr?.nvPr as Record<string, unknown> | undefined;
      const ph = nvPr?.ph as Record<string, unknown> | undefined;
      const placeholderType = ph?.["@_type"] ? String(ph["@_type"]) : "";

      const spPr = spObj.spPr as Record<string, unknown> | undefined;
      const xfrm = spPr?.xfrm as Record<string, unknown> | undefined;
      const off = xfrm?.off as Record<string, unknown> | undefined;
      const yPos = off?.["@_y"] ? Number(off["@_y"]) : Number.MAX_SAFE_INTEGER;

      const { lines, maxFontSize } = extractParagraphLines(spObj.txBody);
      if (lines.length > 0) {
        out.push({ placeholderType, lines, maxFontSize, yPos });
      }
    }
  }

  // Grouped shapes (<p:grpSp>)
  if ("grpSp" in obj) {
    for (const grp of toArray(obj.grpSp)) {
      collectShapesFromTree(grp, out);
    }
  }

  // Table / GraphicFrame text (<p:graphicFrame>)
  if ("graphicFrame" in obj) {
    for (const gf of toArray(obj.graphicFrame)) {
      const gfLines: string[] = [];
      collectTableText(gf, gfLines);
      if (gfLines.length > 0) {
        out.push({
          placeholderType: "table",
          lines: gfLines,
          maxFontSize: 0,
          yPos: Number.MAX_SAFE_INTEGER,
        });
      }
    }
  }

  return out;
}

function collectTableText(node: unknown, out: string[]): void {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectTableText(item, out);
    return;
  }
  const obj = node as Record<string, unknown>;
  if ("txBody" in obj) {
    const { lines } = extractParagraphLines(obj.txBody);
    out.push(...lines);
    return;
  }
  for (const [k, v] of Object.entries(obj)) {
    if (!k.startsWith("@_")) collectTableText(v, out);
  }
}

/**
 * Reads `ppt/presentation.xml` + `ppt/_rels/presentation.xml.rels` with namespace prefixes preserved
 * so `<p:sldId id="256" r:id="rId2"/>` attributes do not collide, returning ordered slide paths
 * and optional PowerPoint Section groups (`p14:sectionLst`).
 */
export async function resolvePresentationOrderAndSections(zip: JSZip): Promise<{
  orderedSlides: Array<{ slidePath: string; slideId: string }>;
  sectionBySlideId: Map<string, string>;
}> {
  const nsParser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    removeNSPrefix: false,
  });

  const relsFile = zip.file("ppt/_rels/presentation.xml.rels");
  const presFile = zip.file("ppt/presentation.xml");
  const orderedSlides: Array<{ slidePath: string; slideId: string }> = [];
  const sectionBySlideId = new Map<string, string>();

  if (relsFile && presFile) {
    try {
      const relsObj = nsParser.parse(await relsFile.async("text"));
      const rels = toArray(relsObj?.Relationships?.Relationship);
      const rIdToPath = new Map<string, string>();
      for (const rel of rels) {
        const id = rel?.["@_Id"];
        const target = rel?.["@_Target"];
        if (id && target) {
          const normalized = target.startsWith("/")
            ? target.slice(1)
            : path.posix.normalize(`ppt/${target}`);
          rIdToPath.set(String(id), normalized);
        }
      }

      const presObj = nsParser.parse(await presFile.async("text"));
      const pres = presObj?.["p:presentation"] || presObj?.presentation;
      const sldIds = toArray(
        pres?.["p:sldIdLst"]?.["p:sldId"] || pres?.sldIdLst?.sldId
      );

      for (const entry of sldIds) {
        const slideId = String(entry?.["@_id"] || "");
        const rId = String(entry?.["@_r:id"] || "");
        const slidePath = rIdToPath.get(rId);
        if (slidePath && zip.file(slidePath)) {
          orderedSlides.push({ slidePath, slideId });
        }
      }

      // Extract PowerPoint Sections (`p14:sectionLst`) from `p:extLst`
      const exts = toArray(pres?.["p:extLst"]?.["p:ext"]);
      for (const ext of exts) {
        const secLst = ext?.["p14:sectionLst"]?.["p14:section"];
        for (const sec of toArray(secLst)) {
          const secName = cleanHeadingTitle(String(sec?.["@_name"] || ""));
          if (!secName) continue;
          const secSldIds = toArray(sec?.["p14:sldIdLst"]?.["p14:sldId"]);
          for (const s of secSldIds) {
            const sid = String(s?.["@_id"] || "");
            if (sid) sectionBySlideId.set(sid, secName);
          }
        }
      }
    } catch {
      // Fallback to file scan below
    }
  }

  if (orderedSlides.length === 0) {
    const slidePaths = Object.keys(zip.files)
      .filter((f) => /^ppt\/slides\/slide\d+\.xml$/i.test(f))
      .sort((a, b) => {
        const numA = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || "0", 10);
        const numB = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || "0", 10);
        return numA - numB;
      });
    for (const sp of slidePaths) {
      orderedSlides.push({ slidePath: sp, slideId: "" });
    }
  }

  return { orderedSlides, sectionBySlideId };
}
