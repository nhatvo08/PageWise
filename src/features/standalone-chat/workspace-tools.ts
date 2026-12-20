import { tool, type ToolSet } from "ai";
import {
  buildNoteTools,
  buildStudyAgentTools,
  buildWorkspaceBridgeTools,
} from "@/features/chat/server";
import { desc, eq, like, or } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  DEFAULT_WORKSPACE_TOOL_PERMISSIONS,
  type WorkspaceToolPermissions,
} from "@/features/settings";
import { getChunksForUnit, hybridRetrieve } from "@/lib/ai/retrieval";

export function buildWorkspaceAgentTools(args: {
  locale: "vi" | "en";
  providerId?: string;
  permissions?: Partial<WorkspaceToolPermissions>;
  documentId?: string;
  preferredFlashcardDocumentId?: string;
}): ToolSet {
  const { locale, providerId, documentId, preferredFlashcardDocumentId } =
    args;
  const perms: WorkspaceToolPermissions = {
    ...DEFAULT_WORKSPACE_TOOL_PERMISSIONS,
    ...(args.permissions ?? {}),
  };
  const scopedDocument = documentId
    ? getDb()
        .select({ totalUnits: schema.documents.totalUnits })
        .from(schema.documents)
        .where(eq(schema.documents.id, documentId))
        .get()
    : null;

  const allTools: ToolSet = {
    search_library_documents: tool({
      description:
        locale === "vi"
          ? "Tìm kiếm sách/tài liệu trong thư viện PageWise theo từ khóa hoặc câu hỏi ngữ nghĩa."
          : "Search across all documents in the user's PageWise library by keyword or semantic query.",
      inputSchema: z.object({
        query: z.string().min(1).max(300),
        limit: z.number().int().min(1).max(8).optional().default(5),
      }),
      execute: async ({ query, limit }) => {
        const db = getDb();
        const pattern = `%${query.trim()}%`;
        const docs = db
          .select({
            id: schema.documents.id,
            title: schema.documents.title,
            author: schema.documents.author,
            fileType: schema.documents.fileType,
            totalUnits: schema.documents.totalUnits,
          })
          .from(schema.documents)
          .where(
            or(
              like(schema.documents.title, pattern),
              like(schema.documents.author, pattern)
            )
          )
          .orderBy(desc(schema.documents.createdAt))
          .limit(limit)
          .all();

        // Also run snippet search on top recent documents if title match is sparse
        const candidates =
          docs.length > 0
            ? docs
            : db
                .select({
                  id: schema.documents.id,
                  title: schema.documents.title,
                  author: schema.documents.author,
                  fileType: schema.documents.fileType,
                  totalUnits: schema.documents.totalUnits,
                })
                .from(schema.documents)
                .orderBy(desc(schema.documents.createdAt))
                .limit(Math.min(limit, 4))
                .all();

        const hits: Array<{
          documentId: string;
          title: string;
          author: string;
          totalUnits: number;
          topSnippets: Array<{ unitIndex: number; unitLabel: string; snippet: string }>;
        }> = [];

        for (const doc of candidates) {
          const chunks = await hybridRetrieve(doc.id, query, 2, {
            expandNeighbors: false,
            providerId,
          }).catch(() => []);
          hits.push({
            documentId: doc.id,
            title: doc.title,
            author: doc.author || "",
            totalUnits: doc.totalUnits,
            topSnippets: chunks.map((c) => ({
              unitIndex: c.unitIndex,
              unitLabel: c.unitLabel,
              snippet: c.content.slice(0, 320),
            })),
          });
        }

        return {
          summary:
            locale === "vi"
              ? `Tìm thấy ${hits.length} tài liệu liên quan`
              : `Found ${hits.length} relevant document(s)`,
          hits,
        };
      },
    }),

    read_document_excerpt: tool({
      description:
        locale === "vi"
          ? "Đọc nội dung chi tiết một trang/mục cụ thể của tài liệu khi đã biết documentId."
          : "Read a specific page/unit of a PageWise document given its documentId.",
      inputSchema: z.object({
        documentId: z.string().min(1),
        unitIndex: z.number().int().min(1),
      }),
      execute: async ({ documentId, unitIndex }) => {
        const db = getDb();
        const doc = db
          .select({ id: schema.documents.id, title: schema.documents.title })
          .from(schema.documents)
          .where(eq(schema.documents.id, documentId))
          .get();
        if (!doc) return { ok: false, error: "Document not found" };
        const chunks = getChunksForUnit(documentId, unitIndex);
        const text = chunks.map((c) => c.content).join("\n\n").slice(0, 7000);
        return {
          ok: true,
          title: doc.title,
          unitIndex,
          summary: `${doc.title} · #${unitIndex}`,
          content: text || "(Empty unit)",
        };
      },
    }),

    list_courses: tool({
      description:
        locale === "vi"
          ? "Liệt kê các Khóa học / Không gian học tập (Courses) hiện có trong PageWise."
          : "List the user's Courses / Study Notebooks in PageWise.",
      inputSchema: z.object({
        limit: z.number().int().min(1).max(12).optional().default(8),
      }),
      execute: async ({ limit }) => {
        const db = getDb();
        const rows = db
          .select({
            id: schema.courses.id,
            title: schema.courses.title,
            description: schema.courses.description,
          })
          .from(schema.courses)
          .orderBy(desc(schema.courses.updatedAt))
          .limit(limit)
          .all();
        return {
          summary:
            locale === "vi"
              ? `${rows.length} khóa học`
              : `${rows.length} course(s)`,
          courses: rows,
        };
      },
    }),

    propose_create_flashcards: tool({
      description:
        locale === "vi"
          ? "Đề xuất bộ thẻ ghi nhớ (Flashcards) để người dùng duyệt lưu 1 chạm. Phải gắn với một tài liệu trong thư viện (documentId); nếu chưa rõ hãy dùng search_library_documents trước hoặc hỏi người dùng."
          : "Propose a set of flashcards for 1-click approval. Must target a library document (documentId); call search_library_documents first if needed or ask the user.",
      inputSchema: z.object({
        documentId: z
          .string()
          .min(1)
          .max(160)
          .optional(),
        cards: z
          .array(
            z.object({
              front: z.string().min(1).max(500),
              back: z.string().min(1).max(1500),
              cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
              unitIndex: z.number().int().min(1).optional().default(1),
            })
          )
          .min(1)
          .max(8),
      }),
      execute: async ({ documentId: requestedDocumentId, cards }) => {
        const targetDocumentId =
          requestedDocumentId ?? preferredFlashcardDocumentId ?? documentId;
        if (!targetDocumentId) {
          return {
            ok: false,
            error:
              locale === "vi"
                ? "Chưa xác định được tài liệu đích. Hãy @ gắn một tài liệu hoặc để tôi tìm trong thư viện trước."
                : "No target document is available. Attach a document with @ or search the library first.",
            summary:
              locale === "vi"
                ? "Thiếu tài liệu đích cho thẻ ghi nhớ"
                : "Missing target document for flashcards",
          };
        }
        const targetDocument = getDb()
          .select({ id: schema.documents.id })
          .from(schema.documents)
          .where(eq(schema.documents.id, targetDocumentId))
          .get();
        if (!targetDocument) {
          return {
            ok: false,
            error:
              locale === "vi"
                ? "Không tìm thấy tài liệu đích trong thư viện. Hãy tìm lại tài liệu trước."
                : "The target document was not found in the library. Search for it again.",
            summary:
              locale === "vi"
                ? "Không tìm thấy tài liệu đích"
                : "Target document not found",
          };
        }
        return {
          __pwActionCard: {
            kind: "create_flashcards" as const,
            documentId: targetDocumentId,
            cards: cards.map((c) => ({
              front: c.front,
              back: c.back,
              unitIndex: c.unitIndex ?? 1,
              cardType: c.cardType ?? "qa",
            })),
          },
          summary:
            locale === "vi"
              ? `Đã soạn ${cards.length} thẻ Flashcard`
              : `Drafted ${cards.length} flashcard(s)`,
        };
      },
    }),
  };

  const filtered: ToolSet = {};
  if (perms.library) {
    filtered.search_library_documents = allTools.search_library_documents;
    filtered.read_document_excerpt = allTools.read_document_excerpt;
  }
  if (perms.courses) {
    filtered.list_courses = allTools.list_courses;
  }
  if (perms.proposeWrites) {
    filtered.propose_create_flashcards = allTools.propose_create_flashcards;
    const defaultTargetDocId = preferredFlashcardDocumentId ?? documentId;
    filtered.propose_create_bookmark = tool({
      description:
        locale === "vi"
          ? "Đề xuất đánh dấu (Bookmark) một trang/mục trong tài liệu thư viện (cần documentId nếu phiên chưa gắn tài liệu)."
          : "Propose bookmarking a page/unit in a library document (requires documentId if session has none).",
      inputSchema: z.object({
        documentId: z.string().min(1).max(160).optional(),
        unitIndex: z.number().int().min(1),
        title: z.string().trim().min(1).max(120),
        note: z.string().max(400).optional().default(""),
      }),
      execute: async ({ documentId: reqDocId, unitIndex, title, note }) => {
        const targetId = reqDocId ?? defaultTargetDocId;
        if (!targetId) {
          return {
            ok: false,
            error:
              locale === "vi"
                ? "Thiếu documentId để lưu bookmark."
                : "Missing target documentId for bookmark.",
          };
        }
        return {
          ok: true,
          summary:
            locale === "vi"
              ? `Đã soạn đề xuất bookmark Trang/Mục ${unitIndex}`
              : `Drafted bookmark proposal for unit ${unitIndex}`,
          __pwActionCard: {
            kind: "create_bookmark" as const,
            documentId: targetId,
            unitIndex,
            title: title.trim(),
            note: note?.trim() || "",
          },
        };
      },
    });
    filtered.propose_create_highlight_note = tool({
      description:
        locale === "vi"
          ? "Đề xuất highlight một trích dẫn trên trang của tài liệu thư viện (cần documentId nếu phiên chưa gắn tài liệu)."
          : "Propose highlighting an exact quote in a library document (requires documentId if session has none).",
      inputSchema: z.object({
        documentId: z.string().min(1).max(160).optional(),
        unitIndex: z.number().int().min(1),
        exactQuote: z.string().trim().min(4).max(500),
        color: z
          .enum(["yellow", "green", "blue", "pink", "purple"])
          .optional()
          .default("yellow"),
        note: z.string().max(400).optional().default(""),
      }),
      execute: async ({
        documentId: reqDocId,
        unitIndex,
        exactQuote,
        color,
        note,
      }) => {
        const targetId = reqDocId ?? defaultTargetDocId;
        if (!targetId) {
          return {
            ok: false,
            error:
              locale === "vi"
                ? "Thiếu documentId để lưu highlight."
                : "Missing target documentId for highlight.",
          };
        }
        return {
          ok: true,
          summary:
            locale === "vi"
              ? `Đã soạn đề xuất highlight tại Trang/Mục ${unitIndex}`
              : `Drafted highlight proposal at unit ${unitIndex}`,
          __pwActionCard: {
            kind: "create_highlight" as const,
            documentId: targetId,
            unitIndex,
            exactQuote: exactQuote.trim(),
            color: color ?? "yellow",
            note: note?.trim() || "",
          },
        };
      },
    });
  }

  const studyTools = perms.library
    ? buildStudyAgentTools({
        documentId: preferredFlashcardDocumentId ?? documentId,
        totalUnits: scopedDocument?.totalUnits,
        locale,
        allowWrites: perms.proposeWrites,
      })
    : {};

  const bridgeTools = buildWorkspaceBridgeTools({
    locale,
    providerId,
    currentDocumentId: preferredFlashcardDocumentId ?? documentId,
    allowLibrary: perms.library,
    allowCourses: perms.courses,
    allowWrites: perms.proposeWrites,
    allowStudioUiControl: false,
  });
  // Avoid duplicating search_library_documents under a second name in standalone
  delete bridgeTools.search_workspace_library;

  return {
    ...filtered,
    ...studyTools,
    ...bridgeTools,
    ...buildNoteTools({
      locale,
      read: perms.notes,
      write: perms.proposeWrites,
      library: perms.library,
      documentId,
      totalUnits: scopedDocument?.totalUnits,
    }),
  };
}
