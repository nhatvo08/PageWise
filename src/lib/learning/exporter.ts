import { getTodayKey } from "@/lib/utils";

export interface ExportHighlight {
  color: string;
  selectedText: string;
  note: string;
  unitIndex: number;
  unitLabel: string;
  createdAt: number;
}

export interface ExportNote {
  id?: string;
  title: string;
  content: string;
  category: string;
  tags: string[];
  unitIndex: number | null;
  unitLabel: string;
  isPinned: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ExportFlashcard {
  front: string;
  back: string;
  unitLabel: string;
}

function escapeYamlString(val: string): string {
  return `"${val.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, " ")}"`;
}

const SIMPLE_YAML_TAG_RE = /^[A-Za-z0-9_/-]+$/;
const YAML_RESERVED_WORDS = /^(true|false|yes|no|on|off|null|~)$/i;

function formatYamlTag(tag: string): string {
  if (SIMPLE_YAML_TAG_RE.test(tag) && !YAML_RESERVED_WORDS.test(tag)) {
    return tag;
  }
  return escapeYamlString(tag);
}

function formatCitationsForMarkdown(content: string): string {
  return content.replace(/\[\[unit:(\d+)\|([^\]]+)\]\]/g, "**[$2]**");
}

export function exportStudyNotesToMarkdown(params: {
  title: string;
  author?: string | null;
  sourceUrl?: string | null;
  notes?: ExportNote[];
  highlights?: ExportHighlight[];
  include?: "all" | "notes" | "highlights";
  includeFrontmatter?: boolean;
}): string {
  const include = params.include ?? "all";
  const includeFrontmatter = params.includeFrontmatter ?? true;
  const notes = include === "highlights" ? [] : params.notes || [];
  const highlights = include === "notes" ? [] : params.highlights || [];

  const today = getTodayKey();
  const allTags = Array.from(
    new Set(notes.flatMap((n) => n.tags || []).filter(Boolean))
  ).sort();

  const lines: string[] = [];

  if (includeFrontmatter) {
    lines.push("---");
    lines.push(`title: ${escapeYamlString(params.title)}`);
    if (params.author) lines.push(`author: ${escapeYamlString(params.author)}`);
    if (params.sourceUrl) {
      lines.push(`source: ${escapeYamlString(params.sourceUrl)}`);
    }
    lines.push(`exported: ${today}`);
    if (allTags.length > 0) {
      lines.push("tags:");
      for (const tg of allTags) {
        lines.push(`  - ${formatYamlTag(tg)}`);
      }
    }
    lines.push("---");
    lines.push("");
  }

  lines.push(`# ${params.title}`);
  if (params.author) lines.push(`*Author: ${params.author}*`);
  if (params.sourceUrl) lines.push(`*Source: ${params.sourceUrl}*`);
  lines.push(`*Exported from PageWise on ${today}*`);
  lines.push("");

  if (notes.length > 0) {
    lines.push("## Study Notes");
    lines.push("");

    const sortedNotes = [...notes].sort(
      (a, b) =>
        Number(b.isPinned) - Number(a.isPinned) ||
        (a.unitIndex ?? 0) - (b.unitIndex ?? 0) ||
        a.createdAt - b.createdAt
    );

    for (const note of sortedNotes) {
      const headingParts: string[] = [];
      if (note.isPinned) headingParts.push("📌");
      headingParts.push(
        note.title.trim() ||
          (note.unitLabel ? `Note — ${note.unitLabel}` : "Untitled Note")
      );
      lines.push(`### ${headingParts.join(" ")}`);

      const meta: string[] = [];
      if (note.unitLabel) meta.push(note.unitLabel);
      else meta.push("Whole Lesson");
      if (note.category && note.category !== "general") {
        meta.push(note.category);
      }
      if (note.tags.length > 0) {
        meta.push(note.tags.map((tg) => `#${tg}`).join(" "));
      }
      lines.push(`*${meta.join(" · ")}*`);
      lines.push("");

      if (note.content.trim()) {
        lines.push(formatCitationsForMarkdown(note.content.trim()));
        lines.push("");
      }
    }
  }

  if (highlights.length > 0) {
    lines.push("## Highlights");
    lines.push("");

    const sortedHls = [...highlights].sort(
      (a, b) => a.unitIndex - b.unitIndex || a.createdAt - b.createdAt
    );

    let lastUnit = "";
    for (const hl of sortedHls) {
      const unitHeading = hl.unitLabel || `Section ${hl.unitIndex}`;
      if (unitHeading !== lastUnit) {
        lines.push(`### ${unitHeading}`);
        lines.push("");
        lastUnit = unitHeading;
      }

      lines.push(`> ${hl.selectedText.replace(/\n/g, "\n> ")}`);
      lines.push(`> — *Highlight (${hl.color})*`);
      if (hl.note.trim()) {
        lines.push("");
        lines.push(`**Note:** ${formatCitationsForMarkdown(hl.note.trim())}`);
      }
      lines.push("");
    }
  }

  return lines.join("\n").trim() + "\n";
}

export function exportHighlightsToMarkdown(params: {
  title: string;
  author?: string | null;
  sourceUrl?: string | null;
  highlights: ExportHighlight[];
}): string {
  const lines: string[] = [];
  lines.push(`# ${params.title}`);
  if (params.author) lines.push(`*Author: ${params.author}*`);
  if (params.sourceUrl) lines.push(`*Source: ${params.sourceUrl}*`);
  lines.push(`*Exported from PageWise on ${getTodayKey()}*`);
  lines.push("");

  const sorted = [...params.highlights].sort(
    (a, b) => a.unitIndex - b.unitIndex || a.createdAt - b.createdAt
  );

  let lastUnit = "";
  for (const hl of sorted) {
    const unitHeading = hl.unitLabel || `Section ${hl.unitIndex}`;
    if (unitHeading !== lastUnit) {
      lines.push(`## ${unitHeading}`);
      lines.push("");
      lastUnit = unitHeading;
    }

    lines.push(`> ${hl.selectedText.replace(/\n/g, "\n> ")}`);
    lines.push(`> — *Highlight (${hl.color})*`);
    if (hl.note.trim()) {
      lines.push("");
      lines.push(`**Note:** ${hl.note.trim()}`);
    }
    lines.push("");
  }

  return lines.join("\n").trim() + "\n";
}

function escapeTsvField(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\r?\n/g, "<br>")
    .replace(/\t/g, "    ")
    .trim();
}

export function exportFlashcardsToAnkiTsv(params: {
  deckTag: string;
  flashcards: ExportFlashcard[];
}): string {
  const safeTag = params.deckTag
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "") || "pagewise";

  const lines: string[] = [
    "#separator:tab",
    "#html:true",
    `#tags column:3`,
  ];

  for (const card of params.flashcards) {
    const front = escapeTsvField(card.front);
    const escapedBack = escapeTsvField(card.back);
    const back = card.unitLabel
      ? `${escapedBack}<br><br><i>[${escapeTsvField(card.unitLabel)}]</i>`
      : escapedBack;
    lines.push(`${front}\t${back}\tpagewise::${safeTag}`);
  }

  return lines.join("\n") + "\n";
}
