import { tool, type ToolSet } from "ai";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";

interface DocumentActionToolOptions {
  documentId: string;
  totalUnits: number;
  locale: "vi" | "en";
}

function readAnnotationsData(
  documentId: string,
  unitIndex: number | undefined,
  want: "all" | "notes" | "highlights" | "bookmarks"
) {
  const db = getDb();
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

  return { notes, highlights, bookmarks };
}

export function buildAnnotationsTool(opts: DocumentActionToolOptions) {
  const { documentId, locale } = opts;
  return tool({
    description:
      locale === "vi"
        ? "Đọc ghi chú cá nhân, highlight và bookmark của người dùng trong tài liệu này (có thể lọc theo số trang)."
        : "Read the user's personal notes, highlights, and bookmarks for this document (optionally filtered by unitIndex).",
    inputSchema: z.object({
      unitIndex: z.number().int().min(1).optional(),
      kind: z
        .enum(["all", "notes", "highlights", "bookmarks"])
        .optional()
        .default("all"),
    }),
    execute: async ({ unitIndex, kind }) => {
      const { notes, highlights, bookmarks } = readAnnotationsData(
        documentId,
        unitIndex,
        kind ?? "all"
      );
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
  });
}

export function buildNavigateViewerTool(opts: DocumentActionToolOptions) {
  const { totalUnits, locale } = opts;
  return tool({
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
  });
}

export function buildDocumentProposalTools(opts: DocumentActionToolOptions): ToolSet {
  const { totalUnits, locale } = opts;
  const maxUnit = Math.max(1, totalUnits);

  return {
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
              unitIndex: z.number().int().min(1).max(maxUnit),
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
        unitIndex: z.number().int().min(1).max(maxUnit),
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
        unitIndex: z.number().int().min(1).max(maxUnit),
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
