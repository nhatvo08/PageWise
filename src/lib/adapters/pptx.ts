import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import {
  chunkSections,
  cleanFileTitle,
  normalizeWhitespace,
  type DocumentAdapter,
  type ParsedDocument,
  type RenderedSection,
  type TocItem,
} from "./types";

function extractAllTextNodes(node: unknown, out: string[] = []): string[] {
  if (node == null) return out;
  if (typeof node === "string" || typeof node === "number") {
    const s = String(node).trim();
    if (s) out.push(s);
    return out;
  }
  if (Array.isArray(node)) {
    for (const item of node) extractAllTextNodes(item, out);
    return out;
  }
  if (typeof node === "object") {
    const obj = node as Record<string, unknown>;
    // Paragraph level: collect runs inside <a:p> as one line
    if ("p" in obj) {
      const paras = Array.isArray(obj.p) ? obj.p : [obj.p];
      for (const p of paras) {
        const lineRuns: string[] = [];
        collectTextRuns(p, lineRuns);
        const line = lineRuns.join("").trim();
        if (line) out.push(line);
      }
      // Continue traversing any other sibling keys except 'p'
      for (const [k, v] of Object.entries(obj)) {
        if (k !== "p" && !k.startsWith("@_")) {
          extractAllTextNodes(v, out);
        }
      }
      return out;
    }
    for (const [k, v] of Object.entries(obj)) {
      if (!k.startsWith("@_")) {
        extractAllTextNodes(v, out);
      }
    }
  }
  return out;
}

function collectTextRuns(node: unknown, runs: string[]): void {
  if (node == null) return;
  if (typeof node === "string" || typeof node === "number") return;
  if (Array.isArray(node)) {
    for (const item of node) collectTextRuns(item, runs);
    return;
  }
  if (typeof node === "object") {
    const obj = node as Record<string, unknown>;
    if ("t" in obj && (typeof obj.t === "string" || typeof obj.t === "number")) {
      runs.push(String(obj.t));
    }
    if ("br" in obj) {
      runs.push("\n");
    }
    for (const [k, v] of Object.entries(obj)) {
      if (k !== "t" && k !== "br" && !k.startsWith("@_")) {
        collectTextRuns(v, runs);
      }
    }
  }
}

export const pptxAdapter: DocumentAdapter = {
  supportedTypes: ["pptx"],

  async parse(buffer: Buffer, fileName: string): Promise<ParsedDocument> {
    const zip = await JSZip.loadAsync(buffer);
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
      removeNSPrefix: true,
      trimValues: false,
    });

    const slidePaths = Object.keys(zip.files)
      .filter((f) => /^ppt\/slides\/slide\d+\.xml$/i.test(f))
      .sort((a, b) => {
        const numA = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || "0", 10);
        const numB = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || "0", 10);
        return numA - numB;
      });

    let title = cleanFileTitle(fileName);
    const sections: RenderedSection[] = [];
    const toc: TocItem[] = [];

    for (let i = 0; i < slidePaths.length; i++) {
      const slidePath = slidePaths[i];
      const slideNum = i + 1;
      const xml = await zip.file(slidePath)!.async("text");
      const parsed = parser.parse(xml);
      const lines = extractAllTextNodes(parsed?.sld?.cSld?.spTree);
      // Deduplicate consecutive identical lines
      const uniqueLines = lines.filter((line, idx) => idx === 0 || line !== lines[idx - 1]);

      const slideTitle = uniqueLines[0] || `Slide ${slideNum}`;
      if (slideNum === 1 && uniqueLines[0] && uniqueLines[0].length <= 120) {
        title = uniqueLines[0];
      }

      // Check speaker notes
      let speakerNotes = "";
      const notesPath = `ppt/notesSlides/notesSlide${slideNum}.xml`;
      const notesFile = zip.file(notesPath);
      if (notesFile) {
        try {
          const notesXml = await notesFile.async("text");
          const parsedNotes = parser.parse(notesXml);
          const noteLines = extractAllTextNodes(parsedNotes?.notes?.cSld?.spTree)
            .filter((l) => !/^\d+$/.test(l.trim()));
          speakerNotes = normalizeWhitespace(noteLines.join("\n"));
        } catch {
          // ignore malformed notes
        }
      }

      const bodyLines = uniqueLines.slice(1);
      const slideContentJson = JSON.stringify({
        title: slideTitle,
        bullets: bodyLines,
      });
      const plainText = normalizeWhitespace(uniqueLines.join("\n"));

      sections.push({
        unitIndex: slideNum,
        unitLabel: `Slide ${slideNum}`,
        heading: slideTitle,
        content: slideContentJson,
        notes: speakerNotes || undefined,
        plainText,
      });

      toc.push({
        id: `slide-${slideNum}`,
        title: `${slideNum}. ${slideTitle.slice(0, 90)}`,
        unitIndex: slideNum,
        level: 1,
      });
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
      toc,
      sections,
      chunks: chunkSections(sections),
    };
  },
};
