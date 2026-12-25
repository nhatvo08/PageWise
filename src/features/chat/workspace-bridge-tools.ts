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
import {
  listCourseStudioCatalog,
  readCourseStudioItemContent,
} from "@/lib/learning/course-studio-reader";

export interface BuildWorkspaceBridgeToolsOptions {
  locale: "vi" | "en";
  providerId?: string;
  currentDocumentId?: string;
  allowLibrary?: boolean;
  allowCourses?: boolean;
  allowWrites?: boolean;
  allowStudioUiControl?: boolean;
}

import { buildWorkspaceProposalTools } from "./workspace-proposal-tools";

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

    tools.search_course_studio_items = tool({
      description: isVi
        ? "Tìm kiếm và liệt kê các tài liệu/học liệu đã lưu trong Studio Học liệu của một khóa học cụ thể hoặc toàn bộ các khóa học (ghi chú, study guide, briefing, FAQ, bảng so sánh, mindmap, slide deck, bảng dữ liệu, timeline, audio, infographic, báo cáo)."
        : "Search and list saved Course Studio items across all courses or a specific course (notes, study guides, briefings, FAQs, comparisons, mindmaps, slide decks, data tables, timelines, audio transcripts, infographics, reports).",
      inputSchema: z.object({
        query: z.string().max(200).optional(),
        courseId: z.string().max(160).optional(),
        kind: z.string().max(60).optional(),
        limit: z.number().int().min(1).max(30).optional().default(15),
      }),
      execute: async ({ query, courseId, kind, limit }) => {
        const items = listCourseStudioCatalog({
          query,
          courseId,
          kind,
          limit: limit ?? 15,
        });
        return {
          ok: true,
          summary: query
            ? isVi
              ? `Tìm thấy ${items.length} học liệu Studio khớp "${query.slice(0, 40)}"`
              : `Found ${items.length} Course Studio item(s) matching "${query.slice(0, 40)}"`
            : isVi
              ? `${items.length} học liệu trong Studio Học liệu`
              : `${items.length} Course Studio item(s)`,
          items,
        };
      },
    });

    tools.read_course_studio_item = tool({
      description: isVi
        ? "Đọc đầy đủ nội dung của một tài liệu trong Studio Học liệu theo itemId (bao gồm Markdown, mindmap Mermaid, slide deck, bảng dữ liệu, timeline, podcast audio, trích dẫn nguồn). Hỗ trợ đọc tiếp tài liệu dài bằng offset."
        : "Read full content of a Course Studio item by itemId (including Markdown, Mermaid mindmaps, slide decks, data tables, timelines, audio transcripts, and citations). Supports offset pagination for long items.",
      inputSchema: z.object({
        itemId: z.string().min(1).max(160),
        offset: z.number().int().min(0).optional(),
        maxChars: z.number().int().min(500).max(24_000).optional(),
      }),
      execute: async ({ itemId, offset, maxChars }) => {
        const item = readCourseStudioItemContent({
          itemId,
          offset,
          maxChars,
        });
        if (!item) {
          return {
            ok: false,
            error: isVi
              ? "Không tìm thấy mục trong Studio Học liệu."
              : "Course Studio item not found.",
          };
        }
        return {
          ok: true,
          summary: isVi
            ? `Đã đọc "${item.title}" (${item.kind}, ${item.returnedChars}/${item.totalChars} ký tự)`
            : `Read "${item.title}" (${item.kind}, ${item.returnedChars}/${item.totalChars} chars)`,
          item: {
            ...item,
            contentMarkdown: item.content,
          },
        };
      },
    });
  }

  if (allowWrites) {
    Object.assign(
      tools,
      buildWorkspaceProposalTools({ isVi, currentDocumentId, allowCourses })
    );
  }

  return tools;
}
