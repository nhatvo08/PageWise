import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";

export interface StudioCitationSummary {
  index?: number;
  documentId: string;
  documentTitle: string;
  unitIndex: number;
  unitLabel: string;
  heading?: string;
}

export interface StudioCatalogEntry {
  id: string;
  courseId: string;
  courseTitle: string;
  kind: string;
  title: string;
  isPinned: boolean;
  totalChars: number;
  citationCount: number;
  snippet: string;
  updatedAt: number;
}

export interface StudioItemReadResult {
  id: string;
  courseId: string;
  courseTitle: string;
  kind: string;
  title: string;
  isPinned: boolean;
  sourceDocIds: string[];
  citations: StudioCitationSummary[];
  exportedNoteId: string | null;
  convertedDocumentId: string | null;
  content: string;
  offset: number;
  returnedChars: number;
  totalChars: number;
  hasMore: boolean;
  nextOffset: number | null;
  updatedAt: number;
}

interface SlideDeckPayload {
  title?: string;
  slides?: Array<{
    title?: string;
    subtitle?: string;
    bullets?: string[];
    body?: string;
    notes?: string;
  }>;
}

interface SpreadsheetPayload {
  sheets?: Array<{
    name?: string;
    rows?: Array<Array<string | number | boolean | null>>;
  }>;
}

interface TimelinePayload {
  events?: Array<{
    title?: string;
    label?: string;
    points?: string[];
    significance?: string;
    cite?: number;
  }>;
}

interface AudioPayload {
  summary?: string;
  hosts?: { a?: string; b?: string };
  turns?: Array<{
    speaker?: string;
    text?: string;
    citationIndex?: number;
  }>;
}

function stripMarkupToText(raw: string): string {
  return raw
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function formatSlideDeck(rawCode: string): string {
  const parsed = safeJsonParse<SlideDeckPayload | null>(rawCode, null);
  if (!parsed || !Array.isArray(parsed.slides) || parsed.slides.length === 0) {
    return "";
  }
  const lines: string[] = [];
  if (parsed.title) lines.push(`# ${parsed.title}`);
  parsed.slides.forEach((slide, idx) => {
    lines.push(`## Slide ${idx + 1}: ${slide.title || ""}`.trim());
    if (slide.subtitle) lines.push(`*${slide.subtitle}*`);
    if (Array.isArray(slide.bullets)) {
      for (const b of slide.bullets) {
        if (b) lines.push(`- ${b}`);
      }
    }
    if (slide.body && !slide.bullets?.includes(slide.body)) {
      lines.push(slide.body);
    }
    if (slide.notes) {
      lines.push(`Speaker notes: ${slide.notes}`);
    }
    lines.push("");
  });
  return lines.join("\n").trim();
}

function formatSpreadsheet(rawCode: string): string {
  const parsed = safeJsonParse<SpreadsheetPayload | null>(rawCode, null);
  if (!parsed || !Array.isArray(parsed.sheets) || parsed.sheets.length === 0) {
    return "";
  }
  const sections: string[] = [];
  for (const sheet of parsed.sheets) {
    const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
    if (rows.length === 0) continue;
    const header = sheet.name ? `### Sheet: ${sheet.name}\n` : "";
    const tableLines = rows.map(
      (r) => `| ${r.map((cell) => String(cell ?? "").replace(/\|/g, "\\|")).join(" | ")} |`
    );
    if (tableLines.length >= 2 && Array.isArray(rows[0])) {
      const sep = `| ${rows[0].map(() => "---").join(" | ")} |`;
      tableLines.splice(1, 0, sep);
    }
    sections.push(`${header}${tableLines.join("\n")}`);
  }
  return sections.join("\n\n").trim();
}

function formatTimeline(payload: Record<string, unknown>): string {
  const tl = payload as TimelinePayload;
  if (!Array.isArray(tl.events) || tl.events.length === 0) return "";
  return tl.events
    .map((ev) => {
      const head = `### ${ev.label ? `${ev.label}: ` : ""}${ev.title || ""}${ev.cite ? ` [${ev.cite}]` : ""}`.trim();
      const pts = Array.isArray(ev.points) ? ev.points.map((p) => `- ${p}`).join("\n") : "";
      const sig = ev.significance ? `Significance: ${ev.significance}` : "";
      return [head, pts, sig].filter(Boolean).join("\n");
    })
    .join("\n\n")
    .trim();
}

function formatAudio(payload: Record<string, unknown>): string {
  const audio = payload as AudioPayload;
  if (!Array.isArray(audio.turns) || audio.turns.length === 0) return "";
  const hostA = audio.hosts?.a || "Host A";
  const hostB = audio.hosts?.b || "Host B";
  const lines: string[] = [];
  if (audio.summary) lines.push(audio.summary.trim());
  for (const t of audio.turns) {
    const speaker = t.speaker === "B" ? hostB : hostA;
    const cite = t.citationIndex ? ` [${t.citationIndex}]` : "";
    if (t.text) lines.push(`**${speaker}**: ${t.text}${cite}`);
  }
  return lines.join("\n\n").trim();
}

/**
 * Extracts full readable text for any Course Studio item, combining Markdown
 * content with structured payload data (Mermaid mindmaps, edited slide decks,
 * spreadsheets, timelines, audio transcripts, and visual artifacts).
 */
export function extractStudioItemReadableContent(
  row: Pick<
    typeof schema.courseStudioItems.$inferSelect,
    "kind" | "title" | "contentMarkdown" | "payloadJson"
  >
): string {
  const markdown = (row.contentMarkdown || "").trim();
  const payload = safeJsonParse<Record<string, unknown>>(row.payloadJson, {});
  const code = typeof payload.code === "string" ? payload.code.trim() : "";

  if (row.kind === "mindmap") {
    const mermaid = typeof payload.mermaidCode === "string" ? payload.mermaidCode.trim() : "";
    const parts: string[] = [];
    if (mermaid) parts.push("```mermaid\n" + mermaid + "\n```");
    if (markdown) parts.push(markdown);
    return parts.join("\n\n").trim();
  }

  if (row.kind === "slide_deck" || row.kind === "slide_overview") {
    const fromCode = code ? formatSlideDeck(code) : "";
    if (fromCode) return fromCode;
    return markdown;
  }

  if (row.kind === "data_table") {
    const fromCode = code ? formatSpreadsheet(code) : "";
    if (fromCode) {
      const intro = markdown.split(/\r?\n\r?\n/)[0]?.trim() || "";
      const hasIntro = intro && !intro.startsWith("|");
      return hasIntro ? `${intro}\n\n${fromCode}` : fromCode;
    }
    return markdown;
  }

  if (row.kind === "timeline") {
    if (markdown) return markdown;
    return formatTimeline(payload);
  }

  if (row.kind === "audio") {
    if (markdown) return markdown;
    return formatAudio(payload);
  }

  if (row.kind === "infographic" || row.kind === "interactive_report") {
    if (markdown) return markdown;
    return code ? stripMarkupToText(code) : "";
  }

  if (markdown) return markdown;
  if (Object.keys(payload).length > 0) {
    return JSON.stringify(payload, null, 2);
  }
  return "";
}

function buildSnippet(text: string, query?: string, maxLen = 240): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "";
  if (!query?.trim()) {
    return clean.length > maxLen ? `${clean.slice(0, maxLen)}…` : clean;
  }
  const lower = clean.toLowerCase();
  const terms = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  let matchIdx = lower.indexOf(query.trim().toLowerCase());
  if (matchIdx === -1) {
    for (const term of terms) {
      const idx = lower.indexOf(term);
      if (idx !== -1) {
        matchIdx = idx;
        break;
      }
    }
  }
  if (matchIdx === -1) {
    return clean.length > maxLen ? `${clean.slice(0, maxLen)}…` : clean;
  }
  const start = Math.max(0, matchIdx - 60);
  const end = Math.min(clean.length, start + maxLen);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < clean.length ? "…" : "";
  return `${prefix}${clean.slice(start, end)}${suffix}`;
}

export function listCourseStudioCatalog(opts?: {
  courseId?: string;
  kind?: string;
  query?: string;
  limit?: number;
}): StudioCatalogEntry[] {
  const db = getDb();
  const conditions = [];
  if (opts?.courseId) {
    conditions.push(eq(schema.courseStudioItems.courseId, opts.courseId));
  }
  if (opts?.kind) {
    conditions.push(eq(schema.courseStudioItems.kind, opts.kind));
  }

  const rows = db
    .select({
      id: schema.courseStudioItems.id,
      courseId: schema.courseStudioItems.courseId,
      courseTitle: schema.courses.title,
      kind: schema.courseStudioItems.kind,
      title: schema.courseStudioItems.title,
      contentMarkdown: schema.courseStudioItems.contentMarkdown,
      payloadJson: schema.courseStudioItems.payloadJson,
      citationsJson: schema.courseStudioItems.citationsJson,
      isPinned: schema.courseStudioItems.isPinned,
      updatedAt: schema.courseStudioItems.updatedAt,
    })
    .from(schema.courseStudioItems)
    .innerJoin(schema.courses, eq(schema.courseStudioItems.courseId, schema.courses.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(
      desc(schema.courseStudioItems.isPinned),
      desc(schema.courseStudioItems.updatedAt)
    )
    .limit(opts?.query ? 200 : Math.min(50, Math.max(1, opts?.limit ?? 25)))
    .all();

  const rawQuery = opts?.query?.trim() || "";
  const queryLower = rawQuery.toLowerCase();
  const queryTerms = queryLower.split(/\s+/).filter((t) => t.length >= 2);
  const maxResults = Math.min(50, Math.max(1, opts?.limit ?? 20));

  const scored: Array<{ score: number; entry: StudioCatalogEntry }> = [];
  for (const row of rows) {
    const fullText = extractStudioItemReadableContent(row);
    const citations = safeJsonParse<StudioCitationSummary[]>(row.citationsJson, []);

    let score = row.isPinned ? 1 : 0;
    if (queryLower) {
      const titleLower = row.title.toLowerCase();
      const courseLower = row.courseTitle.toLowerCase();
      const textLower = fullText.toLowerCase();
      let matched = false;
      if (titleLower.includes(queryLower)) {
        score += 10;
        matched = true;
      }
      if (textLower.includes(queryLower)) {
        score += 6;
        matched = true;
      }
      if (courseLower.includes(queryLower)) {
        score += 3;
        matched = true;
      }
      if (!matched && queryTerms.length > 1) {
        let termHits = 0;
        for (const term of queryTerms) {
          if (titleLower.includes(term) || textLower.includes(term) || courseLower.includes(term)) {
            termHits += 1;
          }
        }
        if (termHits > 0) {
          score += termHits * 2;
          matched = true;
        }
      }
      if (!matched) continue;
    }

    scored.push({
      score,
      entry: {
        id: row.id,
        courseId: row.courseId,
        courseTitle: row.courseTitle,
        kind: row.kind,
        title: row.title,
        isPinned: Boolean(row.isPinned),
        totalChars: fullText.length,
        citationCount: citations.length,
        snippet: buildSnippet(fullText, rawQuery, 220),
        updatedAt: row.updatedAt,
      },
    });
  }

  if (queryLower) {
    scored.sort((a, b) => b.score - a.score || b.entry.updatedAt - a.entry.updatedAt);
  }
  return scored.slice(0, maxResults).map((s) => s.entry);
}

export function readCourseStudioItemContent(opts: {
  itemId: string;
  courseId?: string;
  offset?: number;
  maxChars?: number;
}): StudioItemReadResult | null {
  const db = getDb();
  const row = db
    .select({
      id: schema.courseStudioItems.id,
      courseId: schema.courseStudioItems.courseId,
      courseTitle: schema.courses.title,
      kind: schema.courseStudioItems.kind,
      title: schema.courseStudioItems.title,
      contentMarkdown: schema.courseStudioItems.contentMarkdown,
      payloadJson: schema.courseStudioItems.payloadJson,
      sourceDocIdsJson: schema.courseStudioItems.sourceDocIdsJson,
      citationsJson: schema.courseStudioItems.citationsJson,
      isPinned: schema.courseStudioItems.isPinned,
      exportedNoteId: schema.courseStudioItems.exportedNoteId,
      convertedDocumentId: schema.courseStudioItems.convertedDocumentId,
      updatedAt: schema.courseStudioItems.updatedAt,
    })
    .from(schema.courseStudioItems)
    .innerJoin(schema.courses, eq(schema.courseStudioItems.courseId, schema.courses.id))
    .where(eq(schema.courseStudioItems.id, opts.itemId))
    .get();

  if (!row) return null;
  if (opts.courseId && row.courseId !== opts.courseId) return null;

  const fullText = extractStudioItemReadableContent(row);
  const totalChars = fullText.length;
  const safeOffset = Math.max(0, Math.min(totalChars, opts.offset ?? 0));
  const safeMax = Math.max(500, Math.min(24_000, opts.maxChars ?? 10_000));
  const slice = fullText.slice(safeOffset, safeOffset + safeMax);
  const hasMore = safeOffset + slice.length < totalChars;

  const citations = safeJsonParse<StudioCitationSummary[]>(row.citationsJson, []).map((c) => ({
    index: c.index,
    documentId: c.documentId,
    documentTitle: c.documentTitle,
    unitIndex: c.unitIndex,
    unitLabel: c.unitLabel,
    heading: c.heading || "",
  }));

  return {
    id: row.id,
    courseId: row.courseId,
    courseTitle: row.courseTitle,
    kind: row.kind,
    title: row.title,
    isPinned: Boolean(row.isPinned),
    sourceDocIds: safeJsonParse<string[]>(row.sourceDocIdsJson, []),
    citations: citations.slice(0, 30),
    exportedNoteId: row.exportedNoteId ?? null,
    convertedDocumentId: row.convertedDocumentId ?? null,
    content: slice,
    offset: safeOffset,
    returnedChars: slice.length,
    totalChars,
    hasMore,
    nextOffset: hasMore ? safeOffset + slice.length : null,
    updatedAt: row.updatedAt,
  };
}

export function buildCourseStudioCatalogBlock(
  courseId: string,
  locale: "vi" | "en",
  limit = 15
): string {
  const items = listCourseStudioCatalog({ courseId, limit });
  if (items.length === 0) return "";
  const header =
    locale === "vi"
      ? "HỌC LIỆU ĐÃ LƯU TRONG STUDIO HỌC LIỆU (dùng tool list_and_read_course_studio để đọc đầy đủ):"
      : "SAVED ITEMS IN COURSE STUDIO (use list_and_read_course_studio to read full content):";
  const lines = items.map(
    (item) =>
      `- [itemId=${item.id}] "${item.title}" (kind=${item.kind}${
        item.isPinned ? ", pinned" : ""
      }, ~${item.totalChars} chars)`
  );
  return `${header}\n${lines.join("\n")}`;
}
