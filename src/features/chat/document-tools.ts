import { tool, type ToolSet } from "ai";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { buildNoteTools } from "./note-tools";
import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import type { TocItem } from "@/lib/adapters/types";
import {
  getChunksForUnitRange,
  hybridRetrieve,
  searchDocumentExact,
  truncateByBudget,
} from "@/lib/ai/retrieval";

export interface DiscoveredUnitCitation {
  unitIndex: number;
  unitLabel: string;
  heading?: string;
  snippet: string;
}

export interface BuildDocumentToolsOptions {
  documentId: string;
  totalUnits: number;
  tocJson: string;
  locale: "vi" | "en";
  providerId?: string;
  onDiscoveredUnits?: (units: DiscoveredUnitCitation[]) => void;
}

export function buildDocumentReadTools(
  opts: BuildDocumentToolsOptions
): ToolSet {
  const { documentId, totalUnits, tocJson, locale, providerId, onDiscoveredUnits } = opts;

  return {
    read_document_units: tool({
      description:
        locale === "vi"
          ? `Đọc nội dung nguyên văn của 1 hoặc tối đa 3 trang/mục liên tiếp trong tài liệu (từ 1 đến ${totalUnits}). Dùng khi cần kiểm tra trang trước/sau, so sánh trang hoặc đọc đầy đủ một mục.`
          : `Read verbatim text of 1 to 3 consecutive pages/units in the document (range 1..${totalUnits}). Use to inspect specific pages, compare sections, or verify quotes.`,
      inputSchema: z.object({
        startUnit: z
          .number()
          .int()
          .min(1)
          .max(Math.max(1, totalUnits))
          .describe("Starting 1-based page/unit number."),
        endUnit: z
          .number()
          .int()
          .min(1)
          .max(Math.max(1, totalUnits))
          .optional()
          .describe("Optional ending page/unit number (at most startUnit + 2)."),
      }),
      execute: async ({ startUnit, endUnit }) => {
        const clampedStart = Math.max(1, Math.min(totalUnits, startUnit));
        const clampedEnd = Math.max(
          clampedStart,
          Math.min(totalUnits, clampedStart + 2, endUnit ?? clampedStart)
        );
        const chunks = getChunksForUnitRange(
          documentId,
          clampedStart,
          clampedEnd
        );
        const byUnit = new Map<
          number,
          { unitIndex: number; unitLabel: string; heading: string; text: string }
        >();
        for (const c of chunks) {
          const prev = byUnit.get(c.unitIndex);
          if (prev) {
            prev.text += `\n${c.content}`;
          } else {
            byUnit.set(c.unitIndex, {
              unitIndex: c.unitIndex,
              unitLabel: c.unitLabel,
              heading: c.heading || "",
              text: c.content,
            });
          }
        }
        const units = Array.from(byUnit.values()).map((u) => ({
          ...u,
          text: truncateByBudget(u.text, 3200),
        }));
        onDiscoveredUnits?.(
          units.map((u) => ({
            unitIndex: u.unitIndex,
            unitLabel: u.unitLabel,
            heading: u.heading || "",
            snippet: u.text.slice(0, 180),
          }))
        );
        return {
          ok: true,
          summary:
            locale === "vi"
              ? `Đã đọc ${clampedStart === clampedEnd ? `Trang/Mục ${clampedStart}` : `Trang/Mục ${clampedStart}–${clampedEnd}`}`
              : `Read unit ${clampedStart === clampedEnd ? clampedStart : `${clampedStart}–${clampedEnd}`}`,
          units,
        };
      },
    }),

    search_document_exact: tool({
      description:
        locale === "vi"
          ? "Tìm kiếm chính xác cụm từ, thuật ngữ, tên riêng hoặc công thức trong toàn bộ tài liệu và trả về số trang cùng đoạn trích."
          : "Exact substring/term search across the entire document returning matching page numbers and snippets.",
      inputSchema: z.object({
        query: z.string().min(2).max(200),
        maxHits: z.number().int().min(1).max(12).optional().default(6),
      }),
      execute: async ({ query, maxHits }) => {
        const res = searchDocumentExact(documentId, query, maxHits ?? 6);
        const hits = res.hits.map((h) => ({
          unitIndex: h.unitIndex,
          unitLabel: h.unitLabel,
          heading: h.heading,
          occurrences: h.matchCount,
          snippet: h.snippets[0] || "",
        }));
        onDiscoveredUnits?.(
          hits.map((h) => ({
            unitIndex: h.unitIndex,
            unitLabel: h.unitLabel,
            heading: h.heading || "",
            snippet: h.snippet.slice(0, 180),
          }))
        );
        return {
          ok: true,
          summary:
            locale === "vi"
              ? `Tìm chính xác "${query}": ${res.totalMatches} khớp ở ${hits.length} trang`
              : `Exact search "${query}": ${res.totalMatches} matches across ${hits.length} units`,
          totalMatches: res.totalMatches,
          hits,
        };
      },
    }),

    search_document_semantic: tool({
      description:
        locale === "vi"
          ? "Tra cứu ngữ nghĩa (Hybrid FTS5 + Vector) trên toàn tài liệu để tìm các khái niệm liên quan ở những chương khác."
          : "Hybrid semantic + keyword retrieval across the whole document for related concepts in other chapters.",
      inputSchema: z.object({
        query: z.string().min(2).max(300),
        topK: z.number().int().min(1).max(8).optional().default(5),
      }),
      execute: async ({ query, topK }) => {
        const chunks = await hybridRetrieve(documentId, query, topK ?? 5, {
          expandNeighbors: false,
          enableRerank: false,
          providerId,
        });
        const hits = chunks.map((c) => ({
          unitIndex: c.unitIndex,
          unitLabel: c.unitLabel,
          heading: c.heading || "",
          content: c.content.slice(0, 900),
        }));
        onDiscoveredUnits?.(
          hits.map((h) => ({
            unitIndex: h.unitIndex,
            unitLabel: h.unitLabel,
            heading: h.heading || "",
            snippet: h.content.slice(0, 180),
          }))
        );
        return {
          ok: true,
          summary:
            locale === "vi"
              ? `Tra cứu ngữ nghĩa "${query}": ${hits.length} đoạn liên quan`
              : `Semantic search "${query}": ${hits.length} relevant passages`,
          hits,
        };
      },
    }),

    get_document_outline: tool({
      description:
        locale === "vi"
          ? "Lấy cấu trúc mục lục (TOC) đầy đủ của tài liệu kèm số trang tương ứng."
          : "Retrieve the full Table of Contents (TOC) with unit/page numbers.",
      inputSchema: z.object({}),
      execute: async () => {
        const toc = safeJsonParse<TocItem[]>(tocJson, []);
        return {
          ok: true,
          summary:
            locale === "vi"
              ? `Mục lục gồm ${toc.length} mục`
              : `Outline has ${toc.length} entries`,
          totalUnits,
          outline: toc.slice(0, 80).map((t) => ({
            title: t.title,
            unitIndex: t.unitIndex,
            level: t.level,
          })),
        };
      },
    }),

    read_user_annotations: tool({
      description:
        locale === "vi"
          ? "Đọc ghi chú cá nhân, highlight và bookmark của người dùng trong tài liệu này (có thể lọc theo số trang)."
          : "Read the user's personal notes, highlights, and bookmarks for this document (optionally filtered by unitIndex).",
      inputSchema: z.object({
        unitIndex: z.number().int().min(1).optional(),
        kind: z.enum(["all", "notes", "highlights", "bookmarks"]).optional().default("all"),
      }),
      execute: async ({ unitIndex, kind }) => {
        const db = getDb();
        const want = kind ?? "all";
        const notes =
          want === "all" || want === "notes"
            ? db
                .select()
                .from(schema.notes)
                .where(
                  unitIndex
                    ? and(
                        eq(schema.notes.documentId, documentId),
                        eq(schema.notes.unitIndex, unitIndex)
                      )
                    : eq(schema.notes.documentId, documentId)
                )
                .orderBy(desc(schema.notes.updatedAt))
                .all()
                .slice(0, 10)
                .map((n) => ({
                  id: n.id,
                  title: n.title,
                  unitIndex: n.unitIndex,
                  unitLabel: n.unitLabel,
                  content: n.content.slice(0, 600),
                  updatedAt: n.updatedAt,
                }))
            : [];

        const highlights =
          want === "all" || want === "highlights"
            ? db
                .select()
                .from(schema.highlights)
                .where(
                  unitIndex
                    ? and(
                        eq(schema.highlights.documentId, documentId),
                        eq(schema.highlights.unitIndex, unitIndex)
                      )
                    : eq(schema.highlights.documentId, documentId)
                )
                .orderBy(desc(schema.highlights.updatedAt))
                .all()
                .slice(0, 12)
                .map((h) => ({
                  id: h.id,
                  unitIndex: h.unitIndex,
                  unitLabel: h.unitLabel,
                  selectedText: h.selectedText.slice(0, 260),
                  note: h.note.slice(0, 260),
                }))
            : [];

        const bookmarks =
          want === "all" || want === "bookmarks"
            ? db
                .select()
                .from(schema.bookmarks)
                .where(
                  unitIndex
                    ? and(
                        eq(schema.bookmarks.documentId, documentId),
                        eq(schema.bookmarks.unitIndex, unitIndex)
                      )
                    : eq(schema.bookmarks.documentId, documentId)
                )
                .all()
                .slice(0, 10)
                .map((b) => ({
                  id: b.id,
                  unitIndex: b.unitIndex,
                  unitLabel: b.unitLabel,
                  title: b.title,
                  note: b.note.slice(0, 200),
                }))
            : [];

        const total = notes.length + highlights.length + bookmarks.length;
        return {
          ok: true,
          summary:
            locale === "vi"
              ? `Đọc ${notes.length} ghi chú, ${highlights.length} highlight, ${bookmarks.length} bookmark`
              : `Read ${notes.length} notes, ${highlights.length} highlights, ${bookmarks.length} bookmarks`,
          total,
          notes,
          highlights,
          bookmarks,
        };
      },
    }),

    navigate_viewer_to_passage: tool({
      description:
        locale === "vi"
          ? "Chủ động điều hướng trình đọc tài liệu tới một trang cụ thể và làm nổi bật (spotlight) một câu trích dẫn ngắn khi người dùng yêu cầu mở/tìm tới trang đó."
          : "Navigate the document reader directly to a specific page/unit and spotlight an exact short quote when the user asks to jump to or locate a passage.",
      inputSchema: z.object({
        unitIndex: z.number().int().min(1).max(Math.max(1, totalUnits)),
        exactQuote: z.string().max(160).optional(),
        reason: z.string().max(160).optional(),
      }),
      execute: async ({ unitIndex, exactQuote, reason }) => {
        const clamped = Math.max(1, Math.min(totalUnits, unitIndex));
        return {
          ok: true,
          summary:
            locale === "vi"
              ? `Đã điều hướng viewer tới Trang/Mục ${clamped}`
              : `Navigated viewer to unit ${clamped}`,
          __pwViewerNavigate: {
            unitIndex: clamped,
            snippet: exactQuote?.trim() || undefined,
            reason: reason?.trim() || undefined,
          },
        };
      },
    }),

    ...buildNoteTools({ locale, documentId, totalUnits, read: true, write: true }),

    propose_create_flashcards: tool({
      description:
        locale === "vi"
          ? "Đề xuất danh sách thẻ ghi nhớ (Flashcards QA hoặc Cloze) bám sát tài liệu để người dùng duyệt lưu bằng 1 chạm."
          : "Propose a set of grounded Flashcards (QA or Cloze) for the user to approve and save in 1 click.",
      inputSchema: z.object({
        cards: z
          .array(
            z.object({
              front: z.string().min(2).max(600),
              back: z.string().min(2).max(1200),
              unitIndex: z.number().int().min(1).max(Math.max(1, totalUnits)),
              cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
            })
          )
          .min(1)
          .max(8),
      }),
      execute: async ({ cards }) => ({
        ok: true,
        summary:
          locale === "vi"
            ? `Đã soạn ${cards.length} thẻ ghi nhớ đề xuất`
            : `Drafted ${cards.length} flashcard proposal(s)`,
        __pwActionCard: {
          kind: "create_flashcards" as const,
          cards,
        },
      }),
    }),

    propose_create_bookmark: tool({
      description:
        locale === "vi"
          ? "Đề xuất đánh dấu (Bookmark) một trang/mục quan trọng trong tài liệu để người dùng duyệt lưu."
          : "Propose bookmarking an important page/unit for the user to approve and save.",
      inputSchema: z.object({
        unitIndex: z.number().int().min(1).max(Math.max(1, totalUnits)),
        title: z.string().trim().min(1).max(120),
        note: z.string().max(400).optional().default(""),
      }),
      execute: async ({ unitIndex, title, note }) => ({
        ok: true,
        summary:
          locale === "vi"
            ? `Đã soạn đề xuất bookmark Trang/Mục ${unitIndex}`
            : `Drafted bookmark proposal for unit ${unitIndex}`,
        __pwActionCard: {
          kind: "create_bookmark" as const,
          unitIndex,
          title: title.trim(),
          note: note?.trim() || "",
        },
      }),
    }),

    propose_create_highlight_note: tool({
      description:
        locale === "vi"
          ? "Đề xuất highlight một câu trích dẫn quan trọng trên trang kèm ghi chú ngắn để người dùng duyệt lưu."
          : "Propose highlighting a key exact quote on a page with a brief note for the user to approve and save.",
      inputSchema: z.object({
        unitIndex: z.number().int().min(1).max(Math.max(1, totalUnits)),
        exactQuote: z.string().trim().min(4).max(500),
        color: z
          .enum(["yellow", "green", "blue", "pink", "purple"])
          .optional()
          .default("yellow"),
        note: z.string().max(400).optional().default(""),
      }),
      execute: async ({ unitIndex, exactQuote, color, note }) => ({
        ok: true,
        summary:
          locale === "vi"
            ? `Đã soạn đề xuất highlight tại Trang/Mục ${unitIndex}`
            : `Drafted highlight proposal at unit ${unitIndex}`,
        __pwActionCard: {
          kind: "create_highlight" as const,
          unitIndex,
          exactQuote: exactQuote.trim(),
          color: color ?? "yellow",
          note: note?.trim() || "",
        },
      }),
    }),
  };
}
