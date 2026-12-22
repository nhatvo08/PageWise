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

      const rels = await readSlideRelationships(zip, slidePath, parser);
      if (rels.some(rel => rel.type === "chart")) {
        bodyLines.push(...await extractChartText(zip, parsed?.sld?.cSld?.spTree, rels, parser));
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
