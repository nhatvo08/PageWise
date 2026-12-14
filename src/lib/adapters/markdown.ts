import {
  chunkSections,
  cleanFileTitle,
  normalizeWhitespace,
  type DocumentAdapter,
  type ParsedDocument,
  type RenderedSection,
  type TocItem,
} from "./types";

const STRUCTURAL_HEADING_RE =
  /^(?:chương|phần|bài|mục|chapter|part|section|unit|lesson)\s+(?:\d+|[IVXLCDM]+)\b[^\n]{0,100}$/i;

function splitLongParagraphs(
  rawText: string,
  labelPrefix: string,
  startIndex = 1
): { sections: RenderedSection[]; toc: TocItem[] } {
  const paragraphs = normalizeWhitespace(rawText).split(/\n{2,}/);
  const sections: RenderedSection[] = [];
  const toc: TocItem[] = [];
  let current = "";
  let currentHeading = "";
  let idx = startIndex;

  const flush = () => {
    const body = current.trim();
    if (!body) return;
    const firstLine = body.split("\n")[0]?.replace(/^#{1,6}\s+/, "").trim() || "";
    const heading =
      currentHeading ||
      (firstLine.length > 0 && firstLine.length <= 90
        ? firstLine
        : `${labelPrefix} ${idx}`);
    sections.push({
      unitIndex: idx,
      unitLabel: `${labelPrefix} ${idx}`,
      heading,
      content: body,
      plainText: stripMarkdown(body),
    });
    toc.push({
      id: `sec-${idx}`,
      title: heading,
      unitIndex: idx,
      level: 1,
    });
    idx++;
    current = "";
    currentHeading = "";
  };

  for (const p of paragraphs) {
    const firstLine = p.split("\n")[0]?.trim() || "";
    const isStructural = STRUCTURAL_HEADING_RE.test(firstLine);

    if (isStructural && current.length > 0) {
      flush();
      currentHeading = firstLine;
      current = p;
      continue;
    }
    if (isStructural && !currentHeading) {
      currentHeading = firstLine;
    }

    if (current.length + p.length > 3500 && current.length > 0) {
      flush();
      current = p;
    } else {
      current = current ? `${current}\n\n${p}` : p;
    }
  }

  if (current || sections.length === 0) {
    if (!current) current = rawText.trim();
    flush();
  }

  return { sections, toc };
}

export const markdownAdapter: DocumentAdapter = {
  supportedTypes: ["md", "txt"],

  async parse(buffer: Buffer, fileName: string): Promise<ParsedDocument> {
    const ext = fileName.toLowerCase().endsWith(".txt") ? "txt" : "md";
    let raw = buffer.toString("utf8").replace(/\r\n/g, "\n");

    let detectedTitle = cleanFileTitle(fileName);
    let detectedAuthor = "";

    // Extract optional YAML frontmatter (--- ... ---)
    if (ext === "md" && raw.startsWith("---\n")) {
      const fmEnd = raw.indexOf("\n---\n", 4);
      if (fmEnd !== -1 && fmEnd < 4000) {
        const fmBlock = raw.slice(4, fmEnd);
        const titleMatch = /^title:\s*["']?(.+?)["']?\s*$/m.exec(fmBlock);
        const authorMatch = /^author:\s*["']?(.+?)["']?\s*$/m.exec(fmBlock);
        if (titleMatch?.[1]) detectedTitle = titleMatch[1].trim();
        if (authorMatch?.[1]) detectedAuthor = authorMatch[1].trim();
        raw = raw.slice(fmEnd + 5).trimStart();
      }
    }

    const lines = raw.split("\n");
    const toc: TocItem[] = [];
    const sections: RenderedSection[] = [];

    if (ext === "md") {
      let currentHeading = detectedTitle;
      let currentLines: string[] = [];
      let inCodeBlock = false;
      let sectionIndex = 1;
      let hasExplicitHeading = false;

      const pushSection = () => {
        const body = currentLines.join("\n").trim();
        if (!body && sections.length > 0) return;
        const secIdx = sectionIndex;
        sections.push({
          unitIndex: secIdx,
          unitLabel: `Mục ${secIdx}`,
          heading: currentHeading,
          content: body || raw.trim(),
          plainText: stripMarkdown(body || raw.trim()),
        });
        if (!toc.some((item) => item.unitIndex === secIdx)) {
          toc.push({
            id: `sec-${secIdx}`,
            title: currentHeading,
            unitIndex: secIdx,
            level: 1,
          });
        }
        sectionIndex++;
      };

      for (let li = 0; li < lines.length; li++) {
        const line = lines[li];
        if (line.trim().startsWith("```")) {
          inCodeBlock = !inCodeBlock;
          currentLines.push(line);
          continue;
        }

        const atxMatch = !inCodeBlock ? /^(#{1,4})\s+(.+)$/.exec(line) : null;
        // Support Setext headings (Title\n=== or Title\n---)
        const nextLine = !inCodeBlock && li + 1 < lines.length ? lines[li + 1] : "";
        const setextMatch =
          !atxMatch &&
          !inCodeBlock &&
          line.trim().length > 0 &&
          line.trim().length <= 120 &&
          !line.trim().startsWith("-") &&
          !line.trim().startsWith(">") &&
          /^(=+|-+)\s*$/.test(nextLine.trim())
            ? {
                level: nextLine.trim().startsWith("=") ? 1 : 2,
                text: line.trim(),
              }
            : null;

        if (atxMatch || setextMatch) {
          hasExplicitHeading = true;
          const level = atxMatch
            ? Math.min(3, atxMatch[1].length)
            : setextMatch!.level;
          const headingText = atxMatch
            ? atxMatch[2].replace(/#+\s*$/, "").trim()
            : setextMatch!.text;

          if (level === 1 && toc.length === 0) {
            detectedTitle = headingText;
          }

          if (currentLines.some((l) => l.trim().length > 0)) {
            pushSection();
            currentLines = [];
          }

          currentHeading = headingText;
          toc.push({
            id: `sec-${sectionIndex}`,
            title: headingText,
            unitIndex: sectionIndex,
            level,
          });
          currentLines.push(line);
          if (setextMatch) {
            currentLines.push(nextLine);
            li++;
          }
        } else {
          currentLines.push(line);
        }
      }

      if (!hasExplicitHeading && raw.length > 3800) {
        // Heading-less long Markdown: split cleanly by paragraphs / structural lines
        const split = splitLongParagraphs(raw, "Mục", 1);
        sections.push(...split.sections);
        toc.push(...split.toc);
      } else if (currentLines.length > 0 || sections.length === 0) {
        pushSection();
      }
    } else {
      // Plain text: split by structural markers or readable chunks (~3500 chars)
      const split = splitLongParagraphs(raw, "Phần", 1);
      sections.push(...split.sections);
      toc.push(...split.toc);
    }

    const chunks = chunkSections(sections);

    return {
      title: detectedTitle,
      author: detectedAuthor,
      fileType: ext,
      totalUnits: Math.max(1, sections.length),
      toc,
      sections,
      chunks,
    };
  },
};

function stripMarkdown(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/```[a-zA-Z0-9_-]*\n?/g, "").replace(/```/g, ""))
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~`>]+/g, "")
    .trim();
}
