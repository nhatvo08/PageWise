import {
  cleanHeadingTitle,
  matchHeadingPattern,
  smartSplitFlowBlocks,
  type FlowBlock,
} from "./section-detector";
import {
  chunkSections,
  cleanFileTitle,
  normalizeWhitespace,
  type DocumentAdapter,
  type ParsedDocument,
} from "./types";

const BOLD_ONLY_LINE_RE = /^\*\*([^*\n]{2,115})\*\*$/;
const SETEXT_UNDERLINE_RE = /^(=+|-+)\s*$/;
const FENCE_RE = /^(\s*)(`{3,}|~{3,})/;

function stripMarkdown(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, (m) =>
      m.replace(/```[a-zA-Z0-9_-]*\n?/g, "").replace(/```/g, "")
    )
    .replace(/~~~[\s\S]*?~~~/g, (m) =>
      m.replace(/~~~[a-zA-Z0-9_-]*\n?/g, "").replace(/~~~/g, "")
    )
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^ {0,3}>+[ \t]+/gm, "")
    .replace(/(^|\s)(\*{1,3})(?=\S)([^*\n]+?)(?<=\S)\2(?=\s|[.,!?;:]|$)/g, "$1$3")
    .replace(/(^|\s)(_{1,3})(?=\S)([^_\n]+?)(?<=\S)\2(?=\s|[.,!?;:]|$)/g, "$1$3")
    .replace(/~~([^~\n]+)~~/g, "$1")
    .replace(/`([^`\n]+)`/g, "$1")
    .trim();
}

/**
 * Parses plain text (or heading-less Markdown) into annotated FlowBlocks using
 * multi-genre patterns, underline headings, standalone ALL-CAPS, and dividers.
 */
function parseStructuredPlainText(
  rawText: string,
  labelPrefix: string,
  fallbackTitle: string
) {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  const paragraphs: string[] = [];
  let fence = "";
  for (const para of normalized.split(/\n{2,}/)) {
    if (fence) paragraphs[paragraphs.length - 1] += "\n\n" + para;
    else paragraphs.push(para);
    if (labelPrefix === "Phần") continue;
    for (const line of para.split("\n")) {
      const marker = FENCE_RE.exec(line)?.[2];
      if (!marker) continue;
      if (!fence) fence = marker;
      else if (marker.startsWith(fence) && line.trim() === marker) fence = "";
    }
  }
  const blocks: FlowBlock[] = [];

  for (const para of paragraphs) {
    const trimmedPara = para.trim();
    if (!trimmedPara) continue;
    const text = labelPrefix === "Phần" ? trimmedPara : stripMarkdown(trimmedPara);

    if (labelPrefix !== "Phần" && FENCE_RE.test(trimmedPara)) {
      blocks.push({ html: trimmedPara, text });
      continue;
    }
    const lines = trimmedPara.split("\n");
    const firstLine = lines[0]?.trim() || "";
    const secondLine = lines[1]?.trim() || "";

    // Check Setext-like underline heading in plain text (Title\n=== or Title\n---)
    if (
      lines.length >= 2 &&
      firstLine.length >= 2 &&
      firstLine.length <= 120 &&
      SETEXT_UNDERLINE_RE.test(secondLine)
    ) {
      const level = secondLine.startsWith("=") ? 1 : 2;
      const clean = cleanHeadingTitle(firstLine);
      const pat = matchHeadingPattern(clean, { hasStrongVisual: true });
      blocks.push({
        html: trimmedPara,
        text,
        heading: {
          title: clean,
          rawLevel: pat.matched ? pat.rank : level,
          source: "structure",
          pattern: pat.matched ? pat : undefined,
        },
      });
      continue;
    }

    // Check bold-only markdown line in heading-less MD
    const boldLineMatch =
      lines.length === 1 ? BOLD_ONLY_LINE_RE.exec(firstLine) : null;
    const candidateLine = boldLineMatch ? boldLineMatch[1].trim() : firstLine;
    const isStandaloneSingleLine = lines.length === 1;

    const pat = matchHeadingPattern(candidateLine, {
      hasStrongVisual: Boolean(boldLineMatch) || isStandaloneSingleLine,
      allowAllCaps: isStandaloneSingleLine,
      allowStandaloneRoman: isStandaloneSingleLine,
      allowDivider: isStandaloneSingleLine,
    });

    if (pat.matched && pat.category === "divider") {
      // Visual divider splits without creating a bogus heading named "***"
      blocks.push({ html: trimmedPara, text: "" });
      continue;
    }

    if (
      pat.matched &&
      (isStandaloneSingleLine ||
        pat.confidence >= 0.85 ||
        Boolean(boldLineMatch))
    ) {
      blocks.push({
        html: trimmedPara,
        text,
        heading: {
          title: pat.cleanTitle,
          rawLevel: pat.rank,
          source: "structure",
          pattern: pat,
        },
      });
      continue;
    }

    blocks.push({
      html: trimmedPara,
      text,
    });
  }

  return smartSplitFlowBlocks({
    blocks,
    fallbackTitle,
    unitLabelPrefix: labelPrefix,
    idPrefix: labelPrefix === "Phần" ? "txt-sec" : "md-sec",
    joinHtml: "\n\n",
  });
}

function extractYamlFrontmatter(
  raw: string,
  fallbackTitle: string
): { body: string; title: string; author: string } {
  let detectedTitle = fallbackTitle;
  let detectedAuthor = "";
  let body = raw;

  if (raw.startsWith("---\n")) {
    const fmEnd = raw.indexOf("\n---\n", 4);
    if (fmEnd !== -1 && fmEnd < 4000) {
      const fmBlock = raw.slice(4, fmEnd);
      const titleMatch = /^title:[ \t]*["']?(.*?)["']?[ \t]*$/m.exec(fmBlock);
      const authorMatch = /^author:[ \t]*["']?(.*?)["']?[ \t]*$/m.exec(fmBlock);
      if (titleMatch?.[1]) detectedTitle = titleMatch[1].trim();
      if (authorMatch?.[1]) detectedAuthor = authorMatch[1].trim();
      body = raw.slice(fmEnd + 5).trimStart();
    }
  }

  return { body, title: detectedTitle, author: detectedAuthor };
}

function matchSetextHeading(line: string, nextLine: string) {
  const trimmed = line.trim();
  const nextTrimmed = nextLine.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > 120 ||
    trimmed.startsWith("-") ||
    trimmed.startsWith(">") ||
    !SETEXT_UNDERLINE_RE.test(nextTrimmed)
  ) {
    return null;
  }
  return {
    level: nextTrimmed.startsWith("=") ? 1 : 2,
    text: trimmed,
  };
}

function parseMarkdownHeadingBlocks(raw: string): {
  blocks: FlowBlock[];
  hasExplicitHeading: boolean;
} {
  const lines = raw.split("\n");
  const blocks: FlowBlock[] = [];
  let fenceChar: string | null = null;
  let fenceLen = 0;
  let hasExplicitHeading = false;
  let pendingLines: string[] = [];

  const flushPendingBody = () => {
    const textBody = pendingLines.join("\n").trim();
    pendingLines = [];
    if (!textBody) return;
    blocks.push({ html: textBody, text: stripMarkdown(textBody) });
  };

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    const fenceMatch = FENCE_RE.exec(line);
    if (fenceMatch) {
      const marker = fenceMatch[2];
      const ch = marker[0];
      if (!fenceChar) {
        fenceChar = ch;
        fenceLen = marker.length;
      } else if (fenceChar === ch && marker.length >= fenceLen && line.trim() === marker) {
        fenceChar = null;
        fenceLen = 0;
      }
      pendingLines.push(line);
      continue;
    }

    const inCodeBlock = fenceChar !== null;
    const atxMatch = !inCodeBlock ? /^ {0,3}(#{1,6})[ \t]+(.+)$/.exec(line) : null;
    const nextLine = !inCodeBlock && li + 1 < lines.length ? lines[li + 1] : "";
    const setextMatch =
      !atxMatch && !inCodeBlock ? matchSetextHeading(line, nextLine) : null;

    if (atxMatch || setextMatch) {
      flushPendingBody();
      hasExplicitHeading = true;
      const rawLevel = atxMatch ? Math.min(4, atxMatch[1].length) : setextMatch!.level;
      const headingText = cleanHeadingTitle(
        atxMatch
          ? atxMatch[2].replace(/[ \t]+#+[ \t]*$/, "").trim()
          : setextMatch!.text
      );
      const pat = matchHeadingPattern(headingText, { hasStrongVisual: true });
      const rawBlock = setextMatch ? `${line}\n${nextLine}` : line;
      if (setextMatch) li++;

      blocks.push({
        html: rawBlock,
        text: headingText,
        heading: {
          title: headingText,
          rawLevel,
          source: "native",
          pattern: pat.matched ? pat : undefined,
        },
      });
    } else {
      pendingLines.push(line);
    }
  }
  flushPendingBody();

  return { blocks, hasExplicitHeading };
}

export const markdownAdapter: DocumentAdapter = {
  supportedTypes: ["md", "txt"],

  async parse(buffer: Buffer, fileName: string): Promise<ParsedDocument> {
    const ext = fileName.toLowerCase().endsWith(".txt") ? "txt" : "md";
    const normalized = buffer.toString("utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
    const baseTitle = cleanFileTitle(fileName);

    const { body: raw, title: detectedTitle, author: detectedAuthor } =
      ext === "md"
        ? extractYamlFrontmatter(normalized, baseTitle)
        : { body: normalized, title: baseTitle, author: "" };

    if (ext === "txt") {
      const split = parseStructuredPlainText(raw, "Phần", detectedTitle);
      return {
        title: detectedTitle,
        author: detectedAuthor,
        fileType: "txt",
        totalUnits: Math.max(1, split.sections.length),
        toc: split.toc,
        sections: split.sections,
        chunks: chunkSections(split.sections),
      };
    }

    const { blocks, hasExplicitHeading } = parseMarkdownHeadingBlocks(raw);

    if (!hasExplicitHeading) {
      const split = parseStructuredPlainText(raw, "Mục", detectedTitle);
      return {
        title: detectedTitle,
        author: detectedAuthor,
        fileType: "md",
        totalUnits: Math.max(1, split.sections.length),
        toc: split.toc,
        sections: split.sections,
        chunks: chunkSections(split.sections),
      };
    }

    const split = smartSplitFlowBlocks({
      blocks,
      fallbackTitle: detectedTitle,
      unitLabelPrefix: "Mục",
      idPrefix: "md-sec",
      joinHtml: "\n\n",
    });

    // Only replace frontmatter/filename title with H1 if no explicit YAML title was set
    const finalTitle =
      detectedTitle === baseTitle && split.detectedTitle
        ? split.detectedTitle
        : detectedTitle;

    const sections =
      split.sections.length > 0
        ? split.sections
        : [
            {
              unitIndex: 1,
              unitLabel: "Mục 1",
              heading: finalTitle,
              content: raw.trim(),
              plainText: normalizeWhitespace(stripMarkdown(raw)),
            },
          ];

    return {
      title: finalTitle,
      author: detectedAuthor,
      fileType: "md",
      totalUnits: Math.max(1, sections.length),
      toc: split.toc,
      sections,
      chunks: chunkSections(sections),
    };
  },
};
