import { extractChartText } from "./pptx-charts";
import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import path from "path";
import { assertSafeZipArchive } from "./zip-safety";
import {
  buildActiveHeadingPaths, cleanHeadingTitle, matchHeadingPattern, normalizeTocLevels,
} from "./section-detector";
import {
  chunkSections, cleanFileTitle, normalizeWhitespace, type DocumentAdapter,
  type ExtractedMediaAsset, type ParsedDocument, type RenderedSection, type TocItem,
} from "./types";
import {
  readSlideRelationships, type SlideRelationship, collectShapesFromTree, IGNORED_PLACEHOLDERS, resolvePresentationOrderAndSections,
} from "./pptx-structure";

const SAFE_SLIDE_IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);
const MAX_IMAGES_PER_SLIDE = 6;
const MAX_TOTAL_PPTX_IMAGES = 40;
const MAX_SINGLE_MEDIA_BYTES = 5 * 1024 * 1024;
const MAX_PPTX_SLIDES = 1000;

async function extractSpeakerNotes(
  zip: JSZip,
  slidePath: string,
  slideNum: number,
  parser: XMLParser,
  rels: SlideRelationship[]
): Promise<string> {
  const slideBase = path.posix.basename(slidePath);
  let notesPath = rels.find(rel => rel.type === "notesslide")?.target;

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
  rels: SlideRelationship[],
  slideNum: number,
  extractedMedia: ExtractedMediaAsset[]
): Promise<Array<{ file: string; alt: string }>> {
  if (extractedMedia.length >= MAX_TOTAL_PPTX_IMAGES) return [];

  const slideImages: Array<{ file: string; alt: string }> = [];
  const seenTargets = new Set<string>();

  try {
    for (const rel of rels) {
      if (
        slideImages.length >= MAX_IMAGES_PER_SLIDE ||
        extractedMedia.length >= MAX_TOTAL_PPTX_IMAGES
      ) {
        break;
      }

      const resolvedZipPath = rel.target;
      if (!resolvedZipPath.startsWith("ppt/media/") || resolvedZipPath.includes("..")) continue;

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

interface SlideMeta {
  slideNum: number;
  slideId: string;
  slideTitle: string;
  isDivider: boolean;
  nativeSection?: string;
}

type SlideShape = ReturnType<typeof collectShapesFromTree>[number];

function extractSlideTitleAndBody(shapes: SlideShape[], slideNum: number) {
  // Identify slide title: 1) title/ctrTitle placeholder, 2) largest font shape, 3) first non-empty line
  const titleShape =
    shapes.find(
      (s) => s.placeholderType === "title" || s.placeholderType === "ctrTitle"
    ) ||
    [...shapes]
      .filter((s) => s.maxFontSize >= 20)
      .sort((a, b) => b.maxFontSize - a.maxFontSize || a.yPos - b.yPos)[0] ||
    shapes[0];

  const isTitlePlaceholder =
    titleShape?.placeholderType === "title" || titleShape?.placeholderType === "ctrTitle";
  const rawTitle = isTitlePlaceholder
    ? titleShape.lines.join(" ").trim()
    : titleShape?.lines[0]?.trim() || "";
  const slideTitle = cleanHeadingTitle(rawTitle) || `Slide ${slideNum}`;

  const bodyLines: string[] = [];
  for (const shape of shapes) {
    if (shape === titleShape) {
      if (!isTitlePlaceholder && shape.lines.length > 1) {
        bodyLines.push(...shape.lines.slice(1));
      }
      continue;
    }
    bodyLines.push(...shape.lines);
  }

  return { titleShape, rawTitle, slideTitle, bodyLines };
}

function isSlideSectionDivider(
  titleShape: SlideShape | undefined,
  slideNum: number,
  slideTitle: string,
  bodyLength: number
): boolean {
  if (slideNum <= 1) return false;
  if (titleShape?.placeholderType === "ctrTitle" && bodyLength <= 1) return true;
  if (bodyLength === 0 && slideTitle.length <= 90) return true;
  if (bodyLength > 2) return false;
  const pat = matchHeadingPattern(slideTitle, { hasStrongVisual: true });
  return pat.matched && pat.rank === 1 && pat.confidence >= 0.85;
}

async function parseSingleSlide(params: {
  zip: JSZip;
  parser: XMLParser;
  slidePath: string;
  slideId: string;
  slideNum: number;
  extractedMedia: ExtractedMediaAsset[];
  sectionBySlideId: Map<string, string>;
}): Promise<{
  section: RenderedSection;
  meta: SlideMeta;
  detectedTitle?: string;
}> {
  const { zip, parser, slidePath, slideId, slideNum, extractedMedia, sectionBySlideId } = params;
  const xml = await zip.file(slidePath)!.async("text");
  const parsed = parser.parse(xml);

  const shapes = collectShapesFromTree(parsed?.sld?.cSld?.spTree).filter(
    (s) => !IGNORED_PLACEHOLDERS.has(s.placeholderType)
  );
  const { titleShape, rawTitle, slideTitle, bodyLines } = extractSlideTitleAndBody(shapes, slideNum);

  const rels = await readSlideRelationships(zip, slidePath, parser);
  if (rels.some((rel) => rel.type === "chart")) {
    bodyLines.push(...(await extractChartText(zip, parsed?.sld?.cSld?.spTree, rels, parser)));
  }
  const uniqueBody = bodyLines.filter(
    (line, idx) => idx === 0 || line !== bodyLines[idx - 1]
  );

  const speakerNotes = await extractSpeakerNotes(zip, slidePath, slideNum, parser, rels);
  const slideImages = await extractSlideImages(zip, rels, slideNum, extractedMedia);

  const slideContentJson = JSON.stringify({
    title: slideTitle,
    bullets: uniqueBody,
    images: slideImages,
  });

  return {
    detectedTitle: slideNum === 1 && rawTitle && rawTitle.length <= 120 ? slideTitle : undefined,
    meta: {
      slideNum,
      slideId,
      slideTitle,
      isDivider: isSlideSectionDivider(titleShape, slideNum, slideTitle, uniqueBody.length),
      nativeSection: slideId ? sectionBySlideId.get(slideId) : undefined,
    },
    section: {
      unitIndex: slideNum,
      unitLabel: `Slide ${slideNum}`,
      heading: slideTitle,
      content: slideContentJson,
      notes: speakerNotes || undefined,
      plainText: normalizeWhitespace([slideTitle, ...uniqueBody].join("\n")),
    },
  };
}

function buildPptxToc(
  slideMeta: SlideMeta[],
  hasNativeSections: boolean,
  hasSectionDivider: boolean
): TocItem[] {
  const toc: TocItem[] = [];
  let lastNativeSection = "";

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

  return normalizeTocLevels(toc);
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
    const extractedMedia: ExtractedMediaAsset[] = [];
    const slideMeta: SlideMeta[] = [];
    let hasSectionDivider = false;

    for (let i = 0; i < orderedSlides.length; i++) {
      const { slidePath, slideId } = orderedSlides[i];
      const slideRes = await parseSingleSlide({
        zip,
        parser,
        slidePath,
        slideId,
        slideNum: i + 1,
        extractedMedia,
        sectionBySlideId,
      });
      if (slideRes.detectedTitle) title = slideRes.detectedTitle;
      if (slideRes.meta.isDivider) hasSectionDivider = true;
      slideMeta.push(slideRes.meta);
      sections.push(slideRes.section);
    }

    const normalizedToc = buildPptxToc(slideMeta, hasNativeSections, hasSectionDivider);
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
