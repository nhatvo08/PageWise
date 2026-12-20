import { tool, type ToolSet } from "ai";
import { desc, eq, like, or } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import type { TocItem } from "@/lib/adapters/types";
import {
  getChunksForUnitRange,
  hybridRetrieve,
  searchDocumentExact,
  truncateByBudget,
} from "@/lib/ai/retrieval";
import { safeJsonParse } from "@/lib/utils";

export interface BuildWorkspaceBridgeToolsOptions {
  locale: "vi" | "en";
  providerId?: string;
  currentDocumentId?: string;
  allowLibrary?: boolean;
  allowCourses?: boolean;
  allowWrites?: boolean;
  allowStudioUiControl?: boolean;
}

export function buildWorkspaceBridgeTools(
  opts: BuildWorkspaceBridgeToolsOptions
): ToolSet {
  const {
    locale,
    providerId,
    currentDocumentId,
    allowLibrary = true,
    allowCourses = true,
    allowWrites = true,
    allowStudioUiControl = false,
  } = opts;
  const isVi = locale === "vi";
  const tools: ToolSet = {};

  if (allowStudioUiControl) {
    tools.open_studio_tab = tool({
      description: isVi
        ? "Chuyển trực tiếp sang một tab trong thanh Studio bên phải của trình đọc (notes, flashcards, quiz, mindmap, coach) khi người dùng yêu cầu mở."
        : "Switch directly to a Studio tab in the reader (notes, flashcards, quiz, mindmap, coach) when requested.",
      inputSchema: z.object({
        tab: z.enum(["notes", "flashcards", "quiz", "mindmap", "coach"]),
        reason: z.string().max(160).optional(),
      }),
      execute: async ({ tab, reason }) => ({
        ok: true,
        summary: isVi ? `Đã mở tab Studio: ${tab}` : `Opened Studio tab: ${tab}`,
        __pwUiAction: {
          kind: "open_studio_tab" as const,
          tab,
          reason,
        },
      }),
    });

    tools.open_note_in_studio = tool({
      description: isVi
        ? "Mở trực tiếp một ghi chú cụ thể ngay trong tab Ghi chú của Studio theo noteId."
        : "Open a specific saved note directly inside the Reader Studio Notes tab by noteId.",
      inputSchema: z.object({
        noteId: z.string().min(1).max(160),
      }),
      execute: async ({ noteId }) => {
        const note = getDb()
          .select({ id: schema.notes.id, title: schema.notes.title })
          .from(schema.notes)
          .where(eq(schema.notes.id, noteId))
          .get();
        if (!note) {
          return {
            ok: false,
            error: isVi ? "Không tìm thấy ghi chú." : "Note not found.",
          };
        }
        return {
          ok: true,
          summary: isVi
            ? `Đã mở ghi chú "${note.title || note.id}" trong Studio`
            : `Opened note "${note.title || note.id}" in Studio`,
          __pwUiAction: {
            kind: "open_note" as const,
            noteId: note.id,
            title: note.title || undefined,
          },
        };
      },
    });

    tools.launch_remedial_quiz = tool({
      description: isVi
        ? "Mở tab Quiz và tự động khởi chạy bài kiểm tra củng cố kiến thức cho một trang/mục (hoặc điểm yếu hiện tại)."
        : "Open the Quiz tab and launch a remedial quiz for a unit or current weak spots.",
      inputSchema: z.object({
        unitIndex: z.number().int().min(1).optional(),
        remedial: z.boolean().optional().default(true),
      }),
      execute: async ({ unitIndex, remedial }) => ({
        ok: true,
        summary: isVi
          ? `Đã mở bài kiểm tra${unitIndex ? ` cho Trang/Mục ${unitIndex}` : ""}`
          : `Launched quiz${unitIndex ? ` for unit ${unitIndex}` : ""}`,
        __pwUiAction: {
          kind: "launch_quiz" as const,
          unitIndex,
          remedial: remedial ?? true,
        },
      }),
    });

    tools.start_flashcard_review = tool({
      description: isVi
        ? "Mở tab Flashcards và bắt đầu ngay phiên ôn tập các thẻ đến hạn."
        : "Open the Flashcards tab and immediately start a due-card review session.",
      inputSchema: z.object({}),
      execute: async () => ({
        ok: true,
        summary: isVi
          ? "Đã mở phiên ôn tập Flashcards"
          : "Started Flashcard review session",
        __pwUiAction: {
          kind: "start_flashcard_review" as const,
        },
      }),
    });
  }

  if (allowLibrary) {
    tools.search_workspace_library = tool({
      description: isVi
        ? "Tra cứu chéo toàn bộ thư viện tài liệu/sách trong PageWise (kể cả tài liệu khác ngoài tài liệu đang mở) theo từ khóa hoặc ngữ nghĩa."
        : "Search across all documents in the user's PageWise library (including other books/papers) by keyword or semantics.",
      inputSchema: z.object({
        query: z.string().min(1).max(300),
        limit: z.number().int().min(1).max(6).optional().default(4),
      }),
      execute: async ({ query, limit }) => {
        const db = getDb();
        const pattern = `%${query.trim()}%`;
        const matchedDocs = db
          .select({
            id: schema.documents.id,
            title: schema.documents.title,
            author: schema.documents.author,
            folder: schema.documents.folder,
            tagsJson: schema.documents.tagsJson,
            totalUnits: schema.documents.totalUnits,
          })
          .from(schema.documents)
          .where(
            or(
              like(schema.documents.title, pattern),
              like(schema.documents.author, pattern),
              like(schema.documents.folder, pattern)
            )
          )
          .orderBy(desc(schema.documents.lastOpenedAt))
          .limit(limit ?? 4)
          .all();

        const candidates =
          matchedDocs.length > 0
            ? matchedDocs
            : db
                .select({
                  id: schema.documents.id,
                  title: schema.documents.title,
                  author: schema.documents.author,
                  folder: schema.documents.folder,
                  tagsJson: schema.documents.tagsJson,
                  totalUnits: schema.documents.totalUnits,
                })
                .from(schema.documents)
                .orderBy(desc(schema.documents.lastOpenedAt))
                .limit(Math.min(limit ?? 4, 4))
                .all();

        const hits = [];
        for (const doc of candidates) {
          const chunks = await hybridRetrieve(doc.id, query, 2, {
            expandNeighbors: false,
            providerId,
          }).catch(() => []);
          hits.push({
            documentId: doc.id,
            title: doc.title,
            author: doc.author || "",
            folder: doc.folder || "",
            tags: safeJsonParse<string[]>(doc.tagsJson, []),
            totalUnits: doc.totalUnits,
            isCurrent: doc.id === currentDocumentId,
            snippets: chunks.map((c) => ({
              unitIndex: c.unitIndex,
              unitLabel: c.unitLabel,
              snippet: c.content.slice(0, 280),
            })),
          });
        }

        return {
          ok: true,
          summary: isVi
            ? `Tìm thấy ${hits.length} tài liệu trong thư viện`
            : `Found ${hits.length} library document(s)`,
          hits,
        };
      },
    });

    tools.inspect_document_details = tool({
      description: isVi
        ? "Xem mục lục (TOC), thư mục, thẻ tag và đọc nhanh 1–3 trang liên tiếp của bất kỳ tài liệu nào theo documentId."
        : "Inspect full TOC, folder, tags, and optionally read 1–3 consecutive units of any document by documentId.",
      inputSchema: z.object({
        documentId: z.string().min(1).max(160),
        startUnit: z.number().int().min(1).optional(),
        endUnit: z.number().int().min(1).optional(),
      }),
      execute: async ({ documentId, startUnit, endUnit }) => {
        const doc = getDb()
          .select()
          .from(schema.documents)
          .where(eq(schema.documents.id, documentId))
          .get();
        if (!doc) {
          return {
            ok: false,
            error: isVi ? "Không tìm thấy tài liệu." : "Document not found.",
          };
        }
        const toc = safeJsonParse<TocItem[]>(doc.tocJson, []);
        let units: Array<{ unitIndex: number; unitLabel: string; text: string }> =
          [];
        if (startUnit) {
          const s = Math.max(1, Math.min(doc.totalUnits, startUnit));
          const e = Math.max(s, Math.min(doc.totalUnits, s + 2, endUnit ?? s));
          const chunks = getChunksForUnitRange(doc.id, s, e);
          const map = new Map<
            number,
            { unitIndex: number; unitLabel: string; text: string }
          >();
          for (const c of chunks) {
            const prev = map.get(c.unitIndex);
            if (prev) prev.text += `\n${c.content}`;
            else {
              map.set(c.unitIndex, {
                unitIndex: c.unitIndex,
                unitLabel: c.unitLabel,
                text: c.content,
              });
            }
          }
          units = Array.from(map.values()).map((u) => ({
            ...u,
            text: truncateByBudget(u.text, 2800),
          }));
        }
        return {
          ok: true,
          summary: isVi
            ? `Đã kiểm tra "${doc.title}" (${doc.totalUnits} trang)`
            : `Inspected "${doc.title}" (${doc.totalUnits} units)`,
          document: {
            id: doc.id,
            title: doc.title,
            author: doc.author || "",
            folder: doc.folder || "",
            tags: safeJsonParse<string[]>(doc.tagsJson, []),
            totalUnits: doc.totalUnits,
            currentUnit: doc.currentUnit,
            readingProgress: Math.round(doc.readingProgress * 100),
          },
          outline: toc.slice(0, 60).map((t) => ({
            title: t.title,
            unitIndex: t.unitIndex,
            level: t.level,
          })),
          units,
        };
      },
    });

    tools.search_other_document_exact = tool({
      description: isVi
        ? "Tìm kiếm cụm từ chính xác trong một tài liệu bất kỳ theo documentId."
        : "Run an exact substring search inside any document by documentId.",
      inputSchema: z.object({
        documentId: z.string().min(1).max(160),
        query: z.string().min(2).max(200),
        maxHits: z.number().int().min(1).max(10).optional().default(5),
      }),
      execute: async ({ documentId, query, maxHits }) => {
        const res = searchDocumentExact(documentId, query, maxHits ?? 5);
        return {
          ok: true,
          summary: isVi
            ? `Tìm chính xác "${query}": ${res.totalMatches} khớp`
            : `Exact search "${query}": ${res.totalMatches} match(es)`,
          totalMatches: res.totalMatches,
          hits: res.hits.map((h) => ({
            unitIndex: h.unitIndex,
            unitLabel: h.unitLabel,
            snippet: h.snippets[0] || "",
          })),
        };
      },
    });
  }

  if (allowCourses) {
    tools.inspect_course_details = tool({
      description: isVi
        ? "Xem chi tiết một Khóa học (Course): ngày thi, danh sách tài liệu nguồn và các mục Course Studio đã tạo."
        : "Inspect a Course in detail: exam date, source documents, and saved Course Studio items.",
      inputSchema: z.object({
        courseId: z.string().min(1).max(160).optional(),
      }),
      execute: async ({ courseId }) => {
        const db = getDb();
        if (!courseId) {
          const all = db
            .select({
              id: schema.courses.id,
              title: schema.courses.title,
              examDate: schema.courses.examDate,
            })
            .from(schema.courses)
            .orderBy(desc(schema.courses.updatedAt))
            .limit(8)
            .all();
          return {
            ok: true,
            summary: isVi
              ? `${all.length} khóa học hiện có`
              : `${all.length} course(s) available`,
            courses: all,
          };
        }
        const course = db
          .select()
          .from(schema.courses)
          .where(eq(schema.courses.id, courseId))
          .get();
        if (!course) {
          return {
            ok: false,
            error: isVi ? "Không tìm thấy khóa học." : "Course not found.",
          };
        }
        const docs = db
          .select({
            documentId: schema.courseDocuments.documentId,
            role: schema.courseDocuments.role,
            title: schema.documents.title,
          })
          .from(schema.courseDocuments)
          .innerJoin(
            schema.documents,
            eq(schema.courseDocuments.documentId, schema.documents.id)
          )
          .where(eq(schema.courseDocuments.courseId, course.id))
          .all();

        const studioItems = db
          .select({
            id: schema.courseStudioItems.id,
            kind: schema.courseStudioItems.kind,
            title: schema.courseStudioItems.title,
            isPinned: schema.courseStudioItems.isPinned,
          })
          .from(schema.courseStudioItems)
          .where(eq(schema.courseStudioItems.courseId, course.id))
          .orderBy(desc(schema.courseStudioItems.updatedAt))
          .limit(15)
          .all();

        return {
          ok: true,
          summary: isVi
            ? `Khóa học "${course.title}" (${docs.length} tài liệu, ${studioItems.length} mục Studio)`
            : `Course "${course.title}" (${docs.length} docs, ${studioItems.length} Studio items)`,
          course: {
            id: course.id,
            title: course.title,
            description: course.description,
            examDate: course.examDate,
          },
          documents: docs,
          studioItems,
        };
      },
    });

    tools.read_course_studio_item = tool({
      description: isVi
        ? "Đọc nội dung Markdown chi tiết của một mục Course Studio theo itemId."
        : "Read the Markdown content of a specific Course Studio item by itemId.",
      inputSchema: z.object({
        itemId: z.string().min(1).max(160),
      }),
      execute: async ({ itemId }) => {
        const item = getDb()
          .select()
          .from(schema.courseStudioItems)
          .where(eq(schema.courseStudioItems.id, itemId))
          .get();
        if (!item) {
          return {
            ok: false,
            error: isVi
              ? "Không tìm thấy mục Course Studio."
              : "Course Studio item not found.",
          };
        }
        return {
          ok: true,
          summary: `${item.title} (${item.kind})`,
          item: {
            id: item.id,
            courseId: item.courseId,
            kind: item.kind,
            title: item.title,
            contentMarkdown: item.contentMarkdown.slice(0, 6000),
          },
        };
      },
    });
  }

  if (allowWrites) {
    tools.propose_update_highlight = tool({
      description: isVi
        ? "Đề xuất đổi màu hoặc cập nhật ghi chú trên một highlight hiện có (cần highlightId)."
        : "Propose updating the color or note of an existing highlight (requires highlightId).",
      inputSchema: z.object({
        highlightId: z.string().min(1).max(160),
        color: z.enum(["yellow", "green", "blue", "pink", "purple"]).optional(),
        note: z.string().max(500).optional(),
      }),
      execute: async ({ highlightId, color, note }) => {
        const hl = getDb()
          .select({
            id: schema.highlights.id,
            selectedText: schema.highlights.selectedText,
          })
          .from(schema.highlights)
          .where(eq(schema.highlights.id, highlightId))
          .get();
        if (!hl) {
          return {
            ok: false,
            error: isVi ? "Không tìm thấy highlight." : "Highlight not found.",
          };
        }
        return {
          ok: true,
          summary: isVi
            ? "Đã soạn đề xuất sửa highlight"
            : "Drafted highlight update proposal",
          __pwActionCard: {
            kind: "update_highlight" as const,
            highlightId: hl.id,
            quotePreview: hl.selectedText.slice(0, 140),
            color,
            note,
          },
        };
      },
    });

    tools.propose_delete_highlight = tool({
      description: isVi
        ? "Đề xuất xóa một highlight theo highlightId (luôn hỏi người dùng xác nhận)."
        : "Propose deleting a highlight by highlightId (always requires user confirmation).",
      inputSchema: z.object({
        highlightId: z.string().min(1).max(160),
      }),
      execute: async ({ highlightId }) => {
        const hl = getDb()
          .select({
            id: schema.highlights.id,
            selectedText: schema.highlights.selectedText,
          })
          .from(schema.highlights)
          .where(eq(schema.highlights.id, highlightId))
          .get();
        if (!hl) {
          return {
            ok: false,
            error: isVi ? "Không tìm thấy highlight." : "Highlight not found.",
          };
        }
        return {
          ok: true,
          summary: isVi
            ? "Đã soạn đề xuất xóa highlight"
            : "Drafted highlight deletion proposal",
          __pwActionCard: {
            kind: "delete_highlight" as const,
            highlightId: hl.id,
            quotePreview: hl.selectedText.slice(0, 140),
          },
        };
      },
    });

    tools.propose_update_document_metadata = tool({
      description: isVi
        ? "Đề xuất tổ chức lại tài liệu trong thư viện: gắn thẻ (tags), đặt thư mục (folder) hoặc đổi tiêu đề."
        : "Propose organizing a library document: updating tags, folder, or title.",
      inputSchema: z.object({
        documentId: z.string().min(1).max(160).optional(),
        title: z.string().trim().min(1).max(240).optional(),
        folder: z.string().max(120).optional(),
        tags: z.array(z.string().min(1).max(50)).max(20).optional(),
      }),
      execute: async ({ documentId, title, folder, tags }) => {
        const targetId = documentId ?? currentDocumentId;
        if (!targetId) {
          return {
            ok: false,
            error: isVi ? "Thiếu documentId." : "Missing documentId.",
          };
        }
        const doc = getDb()
          .select({ id: schema.documents.id, title: schema.documents.title })
          .from(schema.documents)
          .where(eq(schema.documents.id, targetId))
          .get();
        if (!doc) {
          return {
            ok: false,
            error: isVi ? "Không tìm thấy tài liệu." : "Document not found.",
          };
        }
        return {
          ok: true,
          summary: isVi
            ? `Đã soạn đề xuất phân loại "${doc.title}"`
            : `Drafted metadata update for "${doc.title}"`,
          __pwActionCard: {
            kind: "update_document_metadata" as const,
            documentId: doc.id,
            documentTitle: doc.title,
            title,
            folder,
            tags,
          },
        };
      },
    });

    tools.propose_update_learner_profile = tool({
      description: isVi
        ? "Đề xuất cập nhật hồ sơ học tập của người dùng (mục tiêu phút học/ngày, trình độ, phong cách giải thích, hướng dẫn học cá nhân)."
        : "Propose updating the user's learner profile (daily study goal minutes, level, explanation style, custom study instructions).",
      inputSchema: z.object({
        dailyGoalMinutes: z.number().int().min(5).max(480).optional(),
        learnerLevel: z.enum(["beginner", "intermediate", "advanced"]).optional(),
        explanationStyle: z
          .enum(["concise", "balanced", "academic"])
          .optional(),
        customStudyInstructions: z.string().max(2000).optional(),
        reason: z.string().max(200).optional(),
      }),
      execute: async (input) => ({
        ok: true,
        summary: isVi
          ? "Đã soạn đề xuất cập nhật hồ sơ học tập"
          : "Drafted learner profile update proposal",
        __pwActionCard: {
          kind: "update_learner_profile" as const,
          ...input,
        },
      }),
    });

    if (allowCourses) {
      tools.propose_create_course_studio_item = tool({
        description: isVi
          ? "Đề xuất lưu một tài liệu tổng hợp (study_guide, briefing, faq, comparison, mindmap, note) vào Course Studio của một Khóa học."
          : "Propose saving a new Course Studio artifact (study_guide, briefing, faq, comparison, mindmap, note) into a Course.",
        inputSchema: z.object({
          courseId: z.string().min(1).max(160),
          itemKind: z
            .enum([
              "note",
              "study_guide",
              "briefing",
              "faq",
              "comparison",
              "mindmap",
            ])
            .default("study_guide"),
          title: z.string().trim().min(2).max(180),
          contentMarkdown: z.string().min(10).max(24000),
        }),
        execute: async ({ courseId, itemKind, title, contentMarkdown }) => {
          const course = getDb()
            .select({ id: schema.courses.id, title: schema.courses.title })
            .from(schema.courses)
            .where(eq(schema.courses.id, courseId))
            .get();
          if (!course) {
            return {
              ok: false,
              error: isVi ? "Không tìm thấy khóa học." : "Course not found.",
            };
          }
          return {
            ok: true,
            summary: isVi
              ? `Đã soạn đề xuất lưu vào Khóa học "${course.title}"`
              : `Drafted Course Studio item for "${course.title}"`,
            __pwActionCard: {
              kind: "create_course_studio_item" as const,
              courseId: course.id,
              courseTitle: course.title,
              itemKind,
              title: title.trim(),
              contentMarkdown,
            },
          };
        },
      });
    }
  }

  return tools;
}
