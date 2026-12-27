import type { NoteLinkType, NoteOutlineHeading } from "@/contracts";
import { extractNoteBlocks } from "./note-blocks";

export interface ParsedWikiLink {
  raw: string;
  linkType: NoteLinkType;
  targetTitle: string;
  targetDocId: string | null;
  targetHeading: string;
  alias: string;
  unitIndex: number | null;
  contextSnippet: string;
  line: number;
}

const BINARY_ATTACHMENT_EXT_RE =
  /\.(png|jpe?g|webp|gif|svg|bmp|ico|pdf|mp3|wav|ogg|mp4|webm|mov|zip)$/i;

/**
 * Strip fenced code blocks (LF and CRLF, including unclosed fences to EOF) and
 * CommonMark inline code spans (single or multi-backtick) while preserving line
 * breaks and character offsets so line numbers and slice indices stay exact.
 */
export function maskCodeRegions(content: string): string {
  if (!content.includes("`") && !content.includes("~~~")) return content;
  const lines = content.split("\n");
  let fenceChar: "`" | "~" | null = null;
  let fenceLen = 0;

  const maskedLines = lines.map((rawLine) => {
    const hasCr = rawLine.endsWith("\r");
    const line = hasCr ? rawLine.slice(0, -1) : rawLine;
    const suffix = hasCr ? "\r" : "";

    if (!fenceChar) {
      const openMatch = /^[ \t]*(`{3,}|~{3,})(.*)$/.exec(line);
      if (openMatch) {
        const marker = openMatch[1];
        const rest = openMatch[2];
        const ch = marker[0] as "`" | "~";
        // Backtick fence info string cannot contain backticks (prevents treating ```inline``` as a fence)
        if (!(ch === "`" && rest.includes("`"))) {
          fenceChar = ch;
          fenceLen = marker.length;
          return " ".repeat(line.length) + suffix;
        }
      }
      // Mask CommonMark inline code spans (supports `` `code` ``).
      // Guard ultra-long single lines (> 100 KB) to prevent slow regex scans on 5 MB notes.
      if (line.length > 100_000) {
        return line + suffix;
      }
      const maskedInline = line.replace(
        /(`+)(?!`)(?:(?!\1)[^\r\n])+\1/g,
        (span) => " ".repeat(span.length)
      );
      return maskedInline + suffix;
    } else {
      const closeRe = new RegExp(`^[ \\t]*${fenceChar}{${fenceLen},}[ \\t]*$`);
      if (closeRe.test(line)) {
        fenceChar = null;
        fenceLen = 0;
      }
      return " ".repeat(line.length) + suffix;
    }
  });

  return maskedLines.join("\n");
}

export function normalizeNoteKey(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").toLowerCase();
}

export function slugifyHeading(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function getLineSnippet(lines: string[], lineIdx: number): string {
  const line = (lines[lineIdx] || "").trim();
  if (line.length <= 220) return line;
  return `${line.slice(0, 217)}...`;
}

/**
 * Parse Obsidian-style links and PageWise citations from markdown content:
 * - [[Note Title]], [[Note Title|Alias]], [[Note Title#Heading]], [[Note Title#Heading|Alias]]
 * - ![[Note Title]] / ![[Note Title#Heading]] (note embeds; binary attachments skipped)
 * - [[doc:doc_id|Title]] (PageWise document reference)
 * - [[unit:N|Label]] (PageWise document unit citation)
 */
export function extractWikiLinks(content: string): ParsedWikiLink[] {
  if (!content) return [];

  const masked = maskCodeRegions(content);
  const rawLines = content.split(/\r?\n/);
  const maskedLines = masked.split(/\r?\n/);
  const results: ParsedWikiLink[] = [];

  const pattern = /(!?)\[\[([^\[\]\n]+)\]\]/g;

  for (let lineIdx = 0; lineIdx < maskedLines.length; lineIdx++) {
    const lineText = maskedLines[lineIdx];
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(lineText)) !== null) {
      const isEmbed = match[1] === "!";
      const inner = match[2].trim();
      if (!inner) continue;

      const contextSnippet = getLineSnippet(rawLines, lineIdx);

      // [[unit:N|Label]]
      const unitMatch = /^unit:(\d+)(?:\|(.*))?$/i.exec(inner);
      if (unitMatch) {
        const unitNum = parseInt(unitMatch[1], 10);
        const label = (unitMatch[2] || `Mục ${unitNum}`).trim();
        results.push({
          raw: match[0],
          linkType: "unit_ref",
          targetTitle: label,
          targetDocId: null,
          targetHeading: "",
          alias: label,
          unitIndex: Number.isNaN(unitNum) ? null : unitNum,
          contextSnippet,
          line: lineIdx + 1,
        });
        continue;
      }

      // [[doc:doc_id|Title]] or [[doc:doc_id]]
      const docMatch = /^doc:([^|\s#]+)(?:#([^|]+))?(?:\|(.*))?$/i.exec(inner);
      if (docMatch) {
        const docId = docMatch[1].trim();
        const heading = (docMatch[2] || "").trim();
        const alias = (docMatch[3] || docId).trim();
        results.push({
          raw: match[0],
          linkType: "doc_ref",
          targetTitle: alias,
          targetDocId: docId,
          targetHeading: heading,
          alias,
          unitIndex: null,
          contextSnippet,
          line: lineIdx + 1,
        });
        continue;
      }

      const pipeIdx = inner.indexOf("|");
      const targetPart = (pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner).trim();
      const alias = (pipeIdx >= 0 ? inner.slice(pipeIdx + 1) : "").trim();

      const hashIdx = targetPart.indexOf("#");
      const targetTitle = (
        hashIdx >= 0 ? targetPart.slice(0, hashIdx) : targetPart
      ).trim();
      const targetHeading = (
        hashIdx >= 0 ? targetPart.slice(hashIdx + 1) : ""
      ).trim();

      if (!targetTitle) continue;
      // Do not treat embedded binary files like ![[diagram.png]] as ghost notes
      if (isEmbed && BINARY_ATTACHMENT_EXT_RE.test(targetTitle)) continue;

      results.push({
        raw: match[0],
        linkType: isEmbed ? "embed" : "wikilink",
        targetTitle,
        targetDocId: null,
        targetHeading,
        alias,
        unitIndex: null,
        contextSnippet,
        line: lineIdx + 1,
      });
    }
  }

  return results;
}

/**
 * Extract Obsidian inline #tags and nested #parent/child tags from markdown.
 * Ignores headings, code blocks, inline code, wikilinks ([[#Heading]]),
 * markdown links, URLs, pure numeric tokens, and hex color codes containing digits.
 */
export function extractInlineTags(content: string): string[] {
  if (!content || !content.includes("#")) return [];
  const masked = maskCodeRegions(content);
  const cleaned = masked
    .replace(/!?\[\[[^\[\]\n]*\]\]/g, " ")
    .replace(/\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/https?:\/\/\S+/g, " ");

  const tagSet = new Set<string>();
  const tagPattern =
    /(?:^|[\s([{-])#([\p{L}\p{N}_-]+(?:\/[\p{L}\p{N}_-]+)*)/gu;

  let match: RegExpExecArray | null;
  while ((match = tagPattern.exec(cleaned)) !== null) {
    const candidate = match[1].trim();
    if (/^\d+$/.test(candidate)) continue;
    // Skip hex color codes only when they contain at least one digit (preserves #add, #bad, #decade, etc.)
    if (
      /[0-9]/.test(candidate) &&
      /^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$|^[0-9a-fA-F]{8}$/.test(candidate)
    ) {
      continue;
    }
    if (candidate.length > 60) continue;
    tagSet.add(candidate);
  }

  return Array.from(tagSet);
}

/**
 * Extract Markdown ATX headings (H1..H6) for the Outline panel.
 */
export function extractHeadings(content: string): NoteOutlineHeading[] {
  if (!content) return [];
  const masked = maskCodeRegions(content);
  const rawLines = content.split(/\r?\n/);
  const maskedLines = masked.split(/\r?\n/);
  const headings: NoteOutlineHeading[] = [];
  const slugCount = new Map<string, number>();

  for (let i = 0; i < maskedLines.length; i++) {
    const m = /^(#{1,6})\s+(.+?)\s*$/.exec(maskedLines[i]);
    if (!m) continue;
    // Per CommonMark ATX heading spec, closing # sequence must be preceded by whitespace
    const rawText = rawLines[i]
      .replace(/^#{1,6}\s+/, "")
      .replace(/\s+#+\s*$/, "")
      .trim();
    if (!rawText) continue;
    const baseSlug = slugifyHeading(rawText) || `heading-${i + 1}`;
    const prev = slugCount.get(baseSlug) || 0;
    slugCount.set(baseSlug, prev + 1);
    const slug = prev === 0 ? baseSlug : `${baseSlug}-${prev}`;

    headings.push({
      level: m[1].length,
      text: rawText,
      slug,
      line: i + 1,
    });
  }

  return headings;
}

export function listNoteBlocks(content: string) {
  return extractNoteBlocks(content, maskCodeRegions(content));
}

export function resolveNoteBlock(content: string, anchor: string) {
  const id = anchor.trim().replace(/^\^/, "");
  const matches = listNoteBlocks(content).filter((block) => block.id === id);
  return matches.length === 1 ? matches[0] : null;
}

/**
 * Extract only the content belonging to a specific heading (for ![[Note#Heading]] embeds).
 */
export function extractSectionByHeading(
  content: string,
  headingQuery: string
): string | null {
  if (!content || !headingQuery.trim()) return null;
  if (headingQuery.trim().startsWith("^")) {
    return resolveNoteBlock(content, headingQuery)?.content ?? null;
  }
  const targetNorm = normalizeNoteKey(headingQuery);
  const targetSlug = slugifyHeading(headingQuery);
  const headings = extractHeadings(content);
  const idx = headings.findIndex(
    (h) => normalizeNoteKey(h.text) === targetNorm || h.slug === targetSlug
  );
  if (idx < 0) return null;

  const target = headings[idx];
  const lines = content.split(/\r?\n/);
  const startLineIdx = target.line - 1;
  let endLineIdx = lines.length;

  for (let i = idx + 1; i < headings.length; i++) {
    if (headings[i].level <= target.level) {
      endLineIdx = headings[i].line - 1;
      break;
    }
  }

  return lines.slice(startLineIdx, endLineIdx).join("\n").trim();
}

/**
 * Update incoming [[OldTitle]], [[OldTitle|Alias]], [[OldTitle#Heading]], ![[OldTitle]]
 * links when a note is renamed. Preserves code blocks, aliases, headings, and embed prefix.
 */
export function renameWikilinksInContent(
  content: string,
  oldTitle: string,
  newTitle: string
): { content: string; changed: boolean } {
  const oldNorm = normalizeNoteKey(oldTitle);
  const trimmedNew = newTitle.trim();
  if (!oldNorm || !trimmedNew || oldNorm === normalizeNoteKey(trimmedNew)) {
    return { content, changed: false };
  }

  const masked = maskCodeRegions(content);
  const pattern = /(!?)\[\[([^\[\]\n]+)\]\]/g;
  let changed = false;
  let out = "";
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(masked)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    const rawSlice = content.slice(start, end);
    const isEmbed = rawSlice.startsWith("![[");
    const inner = rawSlice.slice(isEmbed ? 3 : 2, -2);

    if (/^(unit|doc):/i.test(inner.trim())) {
      continue;
    }

    const pipeIdx = inner.indexOf("|");
    const targetPart = pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner;
    const aliasSuffix = pipeIdx >= 0 ? inner.slice(pipeIdx) : "";

    const hashIdx = targetPart.indexOf("#");
    const targetTitle = (
      hashIdx >= 0 ? targetPart.slice(0, hashIdx) : targetPart
    ).trim();
    const headingSuffix = hashIdx >= 0 ? targetPart.slice(hashIdx) : "";

    if (normalizeNoteKey(targetTitle) === oldNorm) {
      const replacement = `${isEmbed ? "!" : ""}[[${trimmedNew}${headingSuffix}${aliasSuffix}]]`;
      out += content.slice(lastIndex, start) + replacement;
      lastIndex = end;
      changed = true;
    }
  }

  if (!changed) return { content, changed: false };
  out += content.slice(lastIndex);
  return { content: out, changed: true };
}

function maskRangeWithSpaces(str: string, start: number, end: number): string {
  return str.slice(0, start) + " ".repeat(end - start) + str.slice(end);
}

/**
 * Remove all inline `#tag` occurrences (case-insensitive) from markdown prose
 * while preserving fenced code blocks, inline code, wikilinks, markdown links,
 * and URLs. Used when a user clicks `X` on an inline tag chip.
 */
export function removeInlineTagFromMarkdown(
  content: string,
  tag: string
): { content: string; changed: boolean } {
  const cleanTag = tag.trim().replace(/^#/, "");
  if (!content || !cleanTag) return { content, changed: false };

  let masked = maskCodeRegions(content);
  for (const re of [
    /!?\[\[[^\[\]\n]*\]\]/g,
    /\[[^\]]*\]\([^)]*\)/g,
    /https?:\/\/\S+/g,
  ]) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(masked)) !== null) {
      masked = maskRangeWithSpaces(masked, m.index, m.index + m[0].length);
    }
  }

  const targetLower = cleanTag.toLowerCase();
  const tagPattern =
    /(?:^|[\s([{-])(#([\p{L}\p{N}_-]+(?:\/[\p{L}\p{N}_-]+)*))(?![\p{L}\p{N}_/-])/gu;

  const ranges: Array<{ start: number; end: number }> = [];
  let match: RegExpExecArray | null;
  while ((match = tagPattern.exec(masked)) !== null) {
    const matchedTag = match[2];
    if (matchedTag.toLowerCase() !== targetLower) continue;
    const hashToken = match[1];
    const hashOffset = match[0].length - hashToken.length;
    const start = match.index + hashOffset;
    const end = start + hashToken.length;
    ranges.push({ start, end });
  }

  if (ranges.length === 0) return { content, changed: false };

  // Splice from end to start so earlier offsets remain valid
  let next = content;
  for (let i = ranges.length - 1; i >= 0; i--) {
    let { start, end } = ranges[i];
    const before = start > 0 ? next[start - 1] : "";
    const after = end < next.length ? next[end] : "";
    if (before === " " && after === " ") {
      // Collapse double space left between words
      end += 1;
    } else if (before === " " && (after === "" || after === "\n" || after === "\r")) {
      // Remove trailing space before EOL/EOF
      start -= 1;
    } else if ((before === "" || before === "\n") && after === " ") {
      // Remove leading space after SOL
      end += 1;
    }
    next = next.slice(0, start) + next.slice(end);
  }

  return { content: next, changed: true };
}

export function mergeNoteTags(
  explicitTags: string[],
  content: string,
  maxTagLen?: number
): string[] {
  const inlineTags = extractInlineTags(content);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [...explicitTags, ...inlineTags]) {
    let clean = raw.trim().replace(/^#/, "");
    if (maxTagLen) clean = clean.slice(0, maxTagLen);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
    if (out.length >= 50) break;
  }
  return out;
}
