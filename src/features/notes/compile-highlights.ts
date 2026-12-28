import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { resolveSetting } from "@/features/settings/server";
import { ApiError } from "@/shared/api/route-handler";
import { safeJsonParse } from "@/lib/utils";
import type { TocItem } from "@/lib/adapters/types";
import {
  getHighlightRoleLabel,
  parseHighlightSemantics,
  type HighlightColor,
  type HighlightSemanticMap,
  type HighlightSemanticRole,
  type NoteItem,
} from "@/contracts";
import { createNote } from "./service";

const COLOR_VALUES = ["yellow", "green", "blue", "pink", "purple"] as const;

export const compileHighlightsSchema = z.object({
  action: z.literal("compile_highlights").optional(),
  documentId: z.string().min(1),
  groupBy: z.enum(["unit", "semantic_role"]).optional().default("semantic_role"),
  colors: z.array(z.enum(COLOR_VALUES)).optional(),
  unitIndex: z.number().int().min(1).nullable().optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
  saveNote: z.boolean().optional().default(true),
});

export type CompileHighlightsInput = z.infer<typeof compileHighlightsSchema>;

const ROLE_PRIORITY: readonly HighlightSemanticRole[] = [
  "confusion",
  "exam_focus",
  "definition",
  "key_point",
  "example",
];

const ROLE_EMOJI: Record<HighlightSemanticRole, string> = {
  confusion: "❓",
  exam_focus: "🎯",
  definition: "📘",
  key_point: "⭐",
  example: "💡",
};

function findTocHeadingForUnit(toc: TocItem[], unitIndex: number): string | null {
  let best: TocItem | null = null;
  for (const item of toc) {
    if (item.unitIndex <= unitIndex) {
      if (!best || item.unitIndex >= best.unitIndex) {
        best = item;
      }
    }
  }
  return best?.title?.trim() || null;
}

function formatHighlightEntry(
  h: typeof schema.highlights.$inferSelect,
  semantics: HighlightSemanticMap,
  locale: "vi" | "en",
  includeRoleBadge: boolean
): string {
  const color = h.color as HighlightColor;
  const roleLabel = getHighlightRoleLabel(color, locale, semantics);
  const unitTag = h.unitLabel || (locale === "vi" ? `Mục ${h.unitIndex}` : `Unit ${h.unitIndex}`);
  const header = includeRoleBadge
    ? `**[${unitTag}]** · _${roleLabel}_`
    : `**[${unitTag}]**`;
  const quoteLines = h.selectedText
    .trim()
    .split(/\r?\n/)
    .map((line) => `> ${line}`)
    .join("\n");
  const noteLine = h.note?.trim()
    ? `\n- **${locale === "vi" ? "Ghi chú" : "Note"}:** ${h.note.trim()}`
    : "";
  return `${header}\n${quoteLines}${noteLine}`;
}

export function compileHighlightsToNote(input: CompileHighlightsInput): {
  note: NoteItem | null;
  markdown: string;
  highlightCount: number;
} {
  const db = getDb();
  const doc = db
    .select({
      id: schema.documents.id,
      title: schema.documents.title,
      tocJson: schema.documents.tocJson,
    })
    .from(schema.documents)
    .where(eq(schema.documents.id, input.documentId))
    .get();

  if (!doc) {
    throw new ApiError(404, "Document not found");
  }

  const allHighlights = db
    .select()
    .from(schema.highlights)
    .where(eq(schema.highlights.documentId, input.documentId))
    .orderBy(asc(schema.highlights.unitIndex), asc(schema.highlights.createdAt))
    .all();

  const colorSet = input.colors?.length ? new Set(input.colors) : null;
  const filtered = allHighlights.filter((h) => {
    if (input.unitIndex != null && h.unitIndex !== input.unitIndex) return false;
    if (colorSet && !colorSet.has(h.color as HighlightColor)) return false;
    return true;
  });

  if (filtered.length === 0) {
    throw new ApiError(
      400,
      input.locale === "vi"
        ? "Không có highlight nào khớp bộ lọc để biên soạn."
        : "No matching highlights found to compile."
    );
  }

  const rawSemantics = resolveSetting("highlightSemanticsJson", {
    documentId: input.documentId,
  }).value;
  const semantics = parseHighlightSemantics(rawSemantics);
  const toc = safeJsonParse<TocItem[]>(doc.tocJson, []);
  const locale = input.locale;

  const sections: string[] = [];
  const docHeading =
    locale === "vi"
      ? `# Tổng hợp Highlight — ${doc.title}`
      : `# Compiled Highlights — ${doc.title}`;
  sections.push(docHeading);

  const subtitle =
    locale === "vi"
      ? `_Biên soạn cục bộ (0-AI) từ ${filtered.length} đoạn đánh dấu._`
      : `_Compiled locally (0-AI) from ${filtered.length} highlights._`;
  sections.push(subtitle);

  if (input.groupBy === "semantic_role") {
    const byRole = new Map<HighlightSemanticRole, typeof filtered>();
    for (const h of filtered) {
      const role = semantics[h.color as HighlightColor]?.role ?? "key_point";
      const list = byRole.get(role) ?? [];
      list.push(h);
      byRole.set(role, list);
    }

    for (const role of ROLE_PRIORITY) {
      const items = byRole.get(role);
      if (!items || items.length === 0) continue;
      const sampleColor = items[0].color as HighlightColor;
      const roleTitle = getHighlightRoleLabel(sampleColor, locale, semantics);
      const heading = `## ${ROLE_EMOJI[role]} ${roleTitle} (${items.length})`;
      const body = items
        .map((h) => formatHighlightEntry(h, semantics, locale, false))
        .join("\n\n");
      sections.push(`${heading}\n\n${body}`);
    }
  } else {
    const byUnit = new Map<number, typeof filtered>();
    for (const h of filtered) {
      const list = byUnit.get(h.unitIndex) ?? [];
      list.push(h);
      byUnit.set(h.unitIndex, list);
    }

    const sortedUnits = [...byUnit.keys()].sort((a, b) => a - b);
    for (const unitIdx of sortedUnits) {
      const items = byUnit.get(unitIdx) || [];
      const unitLabel =
        items[0]?.unitLabel ||
        (locale === "vi" ? `Mục ${unitIdx}` : `Unit ${unitIdx}`);
      const tocHeading = findTocHeadingForUnit(toc, unitIdx);
      const heading = tocHeading
        ? `## ${unitLabel} — ${tocHeading}`
        : `## ${unitLabel}`;
      const body = items
        .map((h) => formatHighlightEntry(h, semantics, locale, true))
        .join("\n\n");
      sections.push(`${heading}\n\n${body}`);
    }
  }

  const markdown = sections.join("\n\n");

  if (!input.saveNote) {
    return { note: null, markdown, highlightCount: filtered.length };
  }

  const title =
    input.groupBy === "semantic_role"
      ? locale === "vi"
        ? `Biên soạn Highlight theo vai trò (${filtered.length})`
        : `Compiled Highlights by Role (${filtered.length})`
      : locale === "vi"
        ? `Biên soạn Highlight theo mục lục (${filtered.length})`
        : `Compiled Highlights by Outline (${filtered.length})`;

  const note = createNote({
    documentId: input.documentId,
    folderId: null,
    title,
    content: markdown,
    category: "key_idea",
    tags: ["highlights", "compiled-offline"],
    aliases: [],
    properties: {
      compile_mode: input.groupBy,
      highlight_count: String(filtered.length),
      source_mode: "deterministic",
    },
    unitIndex: input.unitIndex ?? null,
    unitLabel:
      input.unitIndex != null
        ? filtered[0]?.unitLabel || ""
        : "",
    dailyDate: null,
    isPinned: false,
    sourceType: "merged_highlights",
  });

  return { note, markdown, highlightCount: filtered.length };
}
