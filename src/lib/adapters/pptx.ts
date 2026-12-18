import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import path from "path";
import { assertSafeZipArchive } from "./zip-safety";
import {
  buildActiveHeadingPaths,
  cleanHeadingTitle,
  matchHeadingPattern,
  normalizeTocLevels,
} from "./section-detector";
import {
  chunkSections,
  cleanFileTitle,
  normalizeWhitespace,
  type DocumentAdapter,
  type ExtractedMediaAsset,
  type ParsedDocument,
  type RenderedSection,
  type TocItem,
} from "./types";

const SAFE_SLIDE_IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);
const MAX_IMAGES_PER_SLIDE = 6;
const MAX_TOTAL_PPTX_IMAGES = 40;
const MAX_SINGLE_MEDIA_BYTES = 5 * 1024 * 1024;
const MAX_PPTX_SLIDES = 1000;

interface SlideShapeInfo {
  placeholderType: string;
  lines: string[];
  maxFontSize: number; // in points
  yPos: number;
}

const IGNORED_PLACEHOLDERS = new Set(["sldNum", "dt", "ftr", "hdr"]);

function toArray<T>(val: T | T[] | undefined): T[] {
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

function collectShapesFromTree(node: unknown, out: SlideShapeInfo[] = []): SlideShapeInfo[] {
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
async function resolvePresentationOrderAndSections(zip: JSZip): Promise<{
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

async function extractSpeakerNotes(
  zip: JSZip,
  slidePath: string,
  slideNum: number,
  parser: XMLParser
): Promise<string> {
  let notesPath = "";
  const slideBase = path.posix.basename(slidePath);
  const relsPath = `ppt/slides/_rels/${slideBase}.rels`;
  const relsFile = zip.file(relsPath);

  if (relsFile) {
    try {
      const relsObj = parser.parse(await relsFile.async("text"));
      const rels = toArray(relsObj?.Relationships?.Relationship);
      const noteRel = rels.find((r) =>
        String(r?.["@_Type"] || "").toLowerCase().includes("notesslide")
      );
      if (noteRel?.["@_Target"]) {
        const target = String(noteRel["@_Target"]);
        notesPath = target.startsWith("/")
          ? target.slice(1)
          : path.posix.join(path.posix.dirname(slidePath), target);
      }
    } catch {
      // Fallback below
    }
  }

  if (!notesPath || !zip.file(notesPath)) {
    const fileNumber = /^slide(\d+)\.xml$/i.exec(slideBase)?.[1] ?? slideNum;
    notesPath = `ppt/notesSlides/notesSlide${fileNumber}.xml`;
  }

  const notesFile = zip.file(notesPath);
  if (!notesFile) return "";

  try {
    const parsedNotes = parser.parse(await notesFile.async("text"));
    const shapes = collectShapesFromTree(parsedNotes?.notes?.cSld?.spTree);
    const noteLines = shapes
      .filter((s) => !IGNORED_PLACEHOLDERS.has(s.placeholderType))
      .flatMap((s) => s.lines)
      .filter((l) => !/^\d+$/.test(l.trim()));
    return normalizeWhitespace(noteLines.join("\n"));
  } catch {
    return "";
  }
}

async function extractSlideImages(
  zip: JSZip,
  slidePath: string,
  slideNum: number,
  parser: XMLParser,
  extractedMedia: ExtractedMediaAsset[]
): Promise<Array<{ file: string; alt: string }>> {
  if (extractedMedia.length >= MAX_TOTAL_PPTX_IMAGES) return [];

  const slideBase = path.posix.basename(slidePath);
  const relsPath = `ppt/slides/_rels/${slideBase}.rels`;
  const relsFile = zip.file(relsPath);
  if (!relsFile) return [];

  const slideImages: Array<{ file: string; alt: string }> = [];
  const seenTargets = new Set<string>();

  try {
    const relsObj = parser.parse(await relsFile.async("text"));
    const rels = toArray(relsObj?.Relationships?.Relationship);
    for (const rel of rels) {
      if (
        slideImages.length >= MAX_IMAGES_PER_SLIDE ||
        extractedMedia.length >= MAX_TOTAL_PPTX_IMAGES
      ) {
        break;
      }

      const relType = String(rel?.["@_Type"] || "").toLowerCase();
      const target = String(rel?.["@_Target"] || "").trim();
      const targetMode = String(rel?.["@_TargetMode"] || "").toLowerCase();
      if (!target || targetMode === "external") continue;
      if (!relType.includes("/image") && !target.toLowerCase().includes("media/")) {
        continue;
      }

      const resolvedZipPath = target.startsWith("/")
        ? target.slice(1)
        : path.posix.normalize(`ppt/slides/${target}`);

      // Guard against zip slip / outside ppt/media/
      if (
        !resolvedZipPath.startsWith("ppt/media/") ||
        resolvedZipPath.includes("..")
      ) {
        continue;
      }

      const ext = path.posix.extname(resolvedZipPath).toLowerCase();
      if (!SAFE_SLIDE_IMAGE_EXTS.has(ext)) continue;
      if (seenTargets.has(resolvedZipPath)) continue;

      const mediaFile = zip.file(resolvedZipPath);
      if (!mediaFile) continue;

      const buf = await mediaFile.async("nodebuffer");
      if (buf.length === 0 || buf.length > MAX_SINGLE_MEDIA_BYTES) continue;

      seenTargets.add(resolvedZipPath);
      const safeFileName = `slide${slideNum}_img${slideImages.length + 1}${ext}`;
      extractedMedia.push({
        relativePath: safeFileName,
        buffer: buf,
      });
      slideImages.push({
        file: safeFileName,
        alt: `Slide ${slideNum} Image ${slideImages.length + 1}`,
      });
    }
  } catch {
    // Non-fatal: continue with text-only slide
  }

  return slideImages;
}

export const pptxAdapter: DocumentAdapter = {
  supportedTypes: ["pptx"],

  async parse(buffer: Buffer, fileName: string): Promise<ParsedDocument> {
    await assertSafeZipArchive(buffer);
    const zip = await JSZip.loadAsync(buffer);
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
      removeNSPrefix: true,
      trimValues: false,
      parseTagValue: false,
    });

    const { orderedSlides, sectionBySlideId } =
      await resolvePresentationOrderAndSections(zip);
    if (orderedSlides.length > MAX_PPTX_SLIDES) {
      throw new Error(
        `PPTX has too many slides (${orderedSlides.length}). Maximum supported is ${MAX_PPTX_SLIDES}.`
      );
    }
    const hasNativeSections = sectionBySlideId.size > 0;

    let title = cleanFileTitle(fileName);
    const sections: RenderedSection[] = [];
    const toc: TocItem[] = [];
    const extractedMedia: ExtractedMediaAsset[] = [];
    let lastNativeSection = "";
    let hasSectionDivider = false;

    const slideMeta: Array<{
      slideNum: number;
      slideId: string;
      slideTitle: string;
      isDivider: boolean;
      nativeSection?: string;
    }> = [];

    for (let i = 0; i < orderedSlides.length; i++) {
      const { slidePath, slideId } = orderedSlides[i];
      const slideNum = i + 1;
      const xml = await zip.file(slidePath)!.async("text");
      const parsed = parser.parse(xml);

      const shapes = collectShapesFromTree(parsed?.sld?.cSld?.spTree).filter(
        (s) => !IGNORED_PLACEHOLDERS.has(s.placeholderType)
      );

      // Identify slide title: 1) title/ctrTitle placeholder, 2) largest font shape, 3) first non-empty line
      const titleShape =
        shapes.find(
          (s) =>
            s.placeholderType === "title" || s.placeholderType === "ctrTitle"
        ) ||
        [...shapes]
          .filter((s) => s.maxFontSize >= 20)
          .sort((a, b) => b.maxFontSize - a.maxFontSize || a.yPos - b.yPos)[0] ||
        shapes[0];

      const rawTitle =
        titleShape?.placeholderType === "title" || titleShape?.placeholderType === "ctrTitle"
          ? titleShape.lines.join(" ").trim()
          : titleShape?.lines[0]?.trim() || "";
      const slideTitle = cleanHeadingTitle(rawTitle) || `Slide ${slideNum}`;

      if (slideNum === 1 && rawTitle && rawTitle.length <= 120) {
        title = slideTitle;
      }

      // Collect body lines (excluding the exact lines already used as title)
      const bodyLines: string[] = [];
      for (const shape of shapes) {
        if (shape === titleShape) {
          // If titleShape came from a non-placeholder fallback with multiple paragraphs, keep rest as body
          if (
            shape.placeholderType !== "title" &&
            shape.placeholderType !== "ctrTitle" &&
            shape.lines.length > 1
          ) {
            bodyLines.push(...shape.lines.slice(1));
          }
          continue;
        }
        bodyLines.push(...shape.lines);
      }

      const uniqueBody = bodyLines.filter(
        (line, idx) => idx === 0 || line !== bodyLines[idx - 1]
      );

      const speakerNotes = await extractSpeakerNotes(zip, slidePath, slideNum, parser);
      const slideImages = await extractSlideImages(
        zip,
        slidePath,
        slideNum,
        parser,
        extractedMedia
      );

      const slideContentJson = JSON.stringify({
        title: slideTitle,
        bullets: uniqueBody,
        images: slideImages,
      });
      const plainText = normalizeWhitespace([slideTitle, ...uniqueBody].join("\n"));

      const isCenteredTitleSlide =
        titleShape?.placeholderType === "ctrTitle" &&
        slideNum > 1 &&
        uniqueBody.length <= 1;
      const pat = matchHeadingPattern(slideTitle, { hasStrongVisual: true });
      const isDivider =
        isCenteredTitleSlide ||
        (slideNum > 1 && uniqueBody.length === 0 && slideTitle.length <= 90) ||
        (slideNum > 1 &&
          uniqueBody.length <= 2 &&
          pat.matched &&
          pat.rank === 1 &&
          pat.confidence >= 0.85);
      if (isDivider) hasSectionDivider = true;

      slideMeta.push({
        slideNum,
        slideId,
        slideTitle,
        isDivider,
        nativeSection: slideId ? sectionBySlideId.get(slideId) : undefined,
      });

      sections.push({
        unitIndex: slideNum,
        unitLabel: `Slide ${slideNum}`,
        heading: slideTitle,
        content: slideContentJson,
        notes: speakerNotes || undefined,
        plainText,
      });
    }

    // Build hierarchical TOC (PowerPoint Sections -> Slides, or Divider Slides -> Slides)
    for (const meta of slideMeta) {
      if (hasNativeSections && meta.nativeSection && meta.nativeSection !== lastNativeSection) {
        lastNativeSection = meta.nativeSection;
        toc.push({
          id: `pptx-sec-${toc.length + 1}`,
          title: meta.nativeSection.slice(0, 120),
          unitIndex: meta.slideNum,
          level: 1,
          source: "native",
        });
      }

      const slideLevel = hasNativeSections
        ? 2
        : hasSectionDivider
          ? meta.isDivider || meta.slideNum === 1
            ? 1
            : 2
          : 1;

      toc.push({
        id: `slide-${meta.slideNum}`,
        title: `${meta.slideNum}. ${meta.slideTitle.slice(0, 95)}`,
        unitIndex: meta.slideNum,
        level: slideLevel,
        source: hasNativeSections ? "native" : "structure",
      });
    }

    const normalizedToc = normalizeTocLevels(toc);
    const headingPaths = buildActiveHeadingPaths(sections.length, normalizedToc);
    for (const sec of sections) {
      const activePath = headingPaths.get(sec.unitIndex);
      if (activePath && hasNativeSections) {
        sec.heading = activePath;
      }
    }

    if (sections.length === 0) {
      sections.push({
        unitIndex: 1,
        unitLabel: "Slide 1",
        heading: title,
        content: JSON.stringify({ title, bullets: [] }),
        plainText: title,
      });
    }

    return {
      title,
      author: "",
      fileType: "pptx",
      totalUnits: sections.length,
      toc: normalizedToc,
      sections,
      chunks: chunkSections(sections),
      extractedMedia: extractedMedia.length > 0 ? extractedMedia : undefined,
    };
  },
};
