import { tool, type ToolSet } from "ai";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import type { TocItem } from "@/lib/adapters/types";
import {
  getChunksForUnitRange,
  hybridRetrieveAcrossDocs,
  searchDocumentExact,
  truncateByBudget,
} from "@/lib/ai/retrieval";
import { safeJsonParse } from "@/lib/utils";
import {
  listCourseStudioCatalog,
  readCourseStudioItemContent,
} from "@/lib/learning/course-studio-reader";
import type { CourseCitationRegistry } from "./course-citation-registry";
import { buildCourseProposalTools } from "./course-proposal-tools";
import type { CourseDetail } from "./schemas";

export interface BuildCourseAgentToolsOptions {
  course: CourseDetail;
  targetDocIds: string[];
  citationRegistry: CourseCitationRegistry;
  locale: "vi" | "en";
  providerId?: string;
  allowWrites?: boolean;
}

/**
 * Course-native agent toolbelt: multi-source outlines, semantic/exact search,
 * consecutive unit reading, cross-source comparison, mastery/studio inspection,
 * smooth Stage/Studio UI navigation, and 1-click Course Action Card proposals.
 */
export function buildCourseAgentTools(opts: BuildCourseAgentToolsOptions): ToolSet {
  const { course, targetDocIds, citationRegistry, locale, providerId, allowWrites = true } = opts;
  const isVi = locale === "vi";
  const targetDocSet = new Set(targetDocIds);
  const targetDocs = course.documents.filter((d) => targetDocSet.has(d.id));
  const docTitleMap = new Map(targetDocs.map((d) => [d.id, d.title]));

  const tools: ToolSet = {
    list_course_sources_and_outlines: tool({
      description: isVi
        ? "Liệt kê các tài liệu nguồn đang chọn trong khóa học kèm vai trò, ghi chú, tiến độ đọc và mục lục (TOC) của từng nguồn hoặc 1 documentId cụ thể."
        : "List selected course source documents with roles, notes, reading progress, and table of contents (TOC) for all or a specific documentId.",
      inputSchema: z.object({
        documentId: z.string().max(160).optional(),
      }),
      execute: async ({ documentId }) => {
        const db = getDb();
        const docsToInspect = documentId
          ? targetDocs.filter((d) => d.id === documentId)
          : targetDocs;
        if (documentId && docsToInspect.length === 0) {
          return {
            ok: false,
            error: isVi
              ? "Tài liệu không nằm trong phạm vi nguồn đang chọn của khóa học."
              : "Document is not in the active course source scope.",
          };
        }
        const items = docsToInspect.map((d) => {
          const row = db
            .select({ tocJson: schema.documents.tocJson, author: schema.documents.author })
            .from(schema.documents)
            .where(eq(schema.documents.id, d.id))
            .get();
          const toc = safeJsonParse<TocItem[]>(row?.tocJson, []);
          const maxEntries = documentId ? 60 : Math.max(8, Math.floor(48 / Math.max(1, docsToInspect.length)));
          return {
            documentId: d.id,
            title: d.title,
            author: row?.author || d.author || "",
            role: d.role,
            groupName: d.groupName || "",
            notes: d.notes || "",
            totalUnits: d.totalUnits,
            readingProgress: d.readingProgress,
            weakSpotCount: d.weakSpotCount,
            masteryScore: d.masteryScore,
            outline: toc.slice(0, maxEntries).map((t) => ({
              title: t.title,
              unitIndex: t.unitIndex,
              level: t.level,
            })),
          };
        });
        return {
          ok: true,
          summary: isVi
            ? `Đã tải mục lục của ${items.length} nguồn tài liệu`
            : `Loaded outlines for ${items.length} course source(s)`,
          sources: items,
        };
      },
    }),

    search_course_semantic: tool({
      description: isVi
        ? "Tìm kiếm ngữ nghĩa kết hợp từ khóa (Hybrid FTS5 + Vector) trên các nguồn tài liệu của khóa học và trả về đoạn trích đã đánh số [n] sẵn để trích dẫn."
        : "Run hybrid FTS5 + Vector semantic search across selected course sources and return numbered [n] passages ready for inline citation.",
      inputSchema: z.object({
        query: z.string().min(2).max(400),
        documentIds: z.array(z.string().min(1)).max(20).optional(),
        limit: z.number().int().min(1).max(12).optional().default(6),
      }),
      execute: async ({ query, documentIds, limit }) => {
        const scopedIds = documentIds?.length
          ? documentIds.filter((id) => targetDocSet.has(id))
          : targetDocIds;
        if (scopedIds.length === 0) {
          return { ok: false, error: isVi ? "Không có tài liệu hợp lệ." : "No valid documents in scope." };
        }
        const chunks = await hybridRetrieveAcrossDocs(scopedIds, query, limit ?? 6, {
          enableRerank: true,
          maxPerDocument: 3,
          courseId: course.id,
          providerId,
        });
        const passages = chunks
          .map((c) => {
            const docId = c.documentId || (scopedIds.length === 1 ? scopedIds[0] : "");
            const cite = citationRegistry.register({
              documentId: docId,
              unitIndex: c.unitIndex,
              unitLabel: c.unitLabel,
              heading: c.heading,
              content: c.content,
              query,
              anchorSnippet: c.anchorSnippet,
            });
            if (!cite) return null;
            return {
              citationIndex: cite.index,
              documentId: cite.documentId,
              documentTitle: cite.documentTitle,
              unitIndex: cite.unitIndex,
              unitLabel: cite.unitLabel,
              heading: cite.heading,
              excerpt: c.content.slice(0, 1400),
            };
          })
          .filter((x): x is NonNullable<typeof x> => Boolean(x));

        return {
          ok: true,
          summary: isVi
            ? `Tìm thấy ${passages.length} đoạn trích liên quan cho "${query.slice(0, 48)}"`
            : `Found ${passages.length} relevant passage(s) for "${query.slice(0, 48)}"`,
          passages,
        };
      },
    }),

    search_course_exact: tool({
      description: isVi
        ? "Tìm kiếm chính xác cụm từ, định lý, ký hiệu, công thức hoặc tên riêng trong một hoặc tất cả tài liệu của khóa học."
        : "Run an exact substring search for a term, formula, theorem, or proper noun across one or all selected course sources.",
      inputSchema: z.object({
        query: z.string().min(2).max(200),
        documentId: z.string().max(160).optional(),
        maxHitsPerDoc: z.number().int().min(1).max(6).optional().default(3),
      }),
      execute: async ({ query, documentId, maxHitsPerDoc }) => {
        const scopedIds = documentId
          ? targetDocSet.has(documentId)
            ? [documentId]
            : []
          : targetDocIds;
        if (scopedIds.length === 0) {
          return { ok: false, error: isVi ? "Tài liệu không thuộc phạm vi khóa học." : "Document outside course scope." };
        }
        const results: Array<{
          citationIndex: number;
          documentId: string;
          documentTitle: string;
          unitIndex: number;
          unitLabel: string;
          snippet: string;
        }> = [];
        for (const docId of scopedIds) {
          const res = searchDocumentExact(docId, query, maxHitsPerDoc ?? 3);
          for (const h of res.hits) {
            const snippet = h.snippets[0] || "";
            const cite = citationRegistry.register({
              documentId: docId,
              unitIndex: h.unitIndex,
              unitLabel: h.unitLabel,
              content: snippet,
              query,
            });
            if (cite) {
              results.push({
                citationIndex: cite.index!,
                documentId: docId,
                documentTitle: docTitleMap.get(docId) || "Document",
                unitIndex: h.unitIndex,
                unitLabel: h.unitLabel,
                snippet,
              });
            }
          }
        }
        return {
          ok: true,
          summary: isVi
            ? `Tìm chính xác "${query}": ${results.length} vị trí khớp`
            : `Exact search "${query}": ${results.length} hit(s)`,
          hits: results.slice(0, 18),
        };
      },
    }),

    read_course_source_units: tool({
      description: isVi
        ? "Đọc đầy đủ nội dung 1–4 trang/mục liên tiếp của một tài liệu nguồn trong khóa học (tự động cấp số trích dẫn [n])."
        : "Read 1–4 consecutive units/pages of a course source document in full (automatically registers [n] citations).",
      inputSchema: z.object({
        documentId: z.string().min(1).max(160),
        startUnit: z.number().int().min(1),
        endUnit: z.number().int().min(1).optional(),
      }),
      execute: async ({ documentId, startUnit, endUnit }) => {
        const doc = targetDocs.find((d) => d.id === documentId);
        if (!doc) {
          return { ok: false, error: isVi ? "Tài liệu không thuộc phạm vi nguồn đang chọn." : "Document not in active course sources." };
        }
        const s = Math.max(1, Math.min(doc.totalUnits, startUnit));
        const e = Math.max(s, Math.min(doc.totalUnits, s + 3, endUnit ?? s));
        const chunks = getChunksForUnitRange(doc.id, s, e);
        const byUnit = new Map<number, { unitIndex: number; unitLabel: string; heading: string; text: string }>();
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
        const units = Array.from(byUnit.values()).map((u) => {
          const text = truncateByBudget(u.text, 4200);
          const cite = citationRegistry.register({
            documentId: doc.id,
            unitIndex: u.unitIndex,
            unitLabel: u.unitLabel,
            heading: u.heading,
            content: text,
          });
          return {
            citationIndex: cite?.index,
            unitIndex: u.unitIndex,
            unitLabel: u.unitLabel,
            heading: u.heading,
            text,
          };
        });
        return {
          ok: true,
          summary: isVi
            ? `Đã đọc "${doc.title}" (Mục ${s}–${e})`
            : `Read "${doc.title}" (Units ${s}–${e})`,
          documentId: doc.id,
          documentTitle: doc.title,
          units,
        };
      },
    }),

    compare_sources_on_topic: tool({
      description: isVi
        ? "Truy xuất song song các đoạn về cùng một chủ đề trên nhiều tài liệu nguồn để so sánh quan điểm, định nghĩa, phương pháp hoặc phát hiện mâu thuẫn."
        : "Retrieve passages on a topic in parallel across multiple course sources to compare perspectives, definitions, methods, or contradictions.",
      inputSchema: z.object({
        topic: z.string().min(2).max(300),
        documentIds: z.array(z.string().min(1)).max(10).optional(),
        perSourceLimit: z.number().int().min(1).max(3).optional().default(2),
      }),
      execute: async ({ topic, documentIds, perSourceLimit }) => {
        const scopedDocs = (documentIds?.length
          ? targetDocs.filter((d) => documentIds.includes(d.id))
          : targetDocs
        ).slice(0, 6);
        const perLimit = perSourceLimit ?? 2;
        const grouped = await Promise.all(
          scopedDocs.map(async (doc) => {
            const hits = await hybridRetrieveAcrossDocs([doc.id], topic, perLimit, {
              enableRerank: false,
              maxPerDocument: perLimit,
              courseId: course.id,
              providerId,
            });
            const passages = hits
              .map((c) => {
                const cite = citationRegistry.register({
                  documentId: doc.id,
                  unitIndex: c.unitIndex,
                  unitLabel: c.unitLabel,
                  heading: c.heading,
                  content: c.content,
                  query: topic,
                });
                if (!cite) return null;
                return {
                  citationIndex: cite.index,
                  unitIndex: cite.unitIndex,
                  unitLabel: cite.unitLabel,
                  heading: cite.heading,
                  excerpt: c.content.slice(0, 1000),
                };
              })
              .filter((x): x is NonNullable<typeof x> => Boolean(x));
            return {
              documentId: doc.id,
              documentTitle: doc.title,
              role: doc.role,
              passages,
            };
          })
        );
        const matchedSources = grouped.filter((g) => g.passages.length > 0).length;
        return {
          ok: true,
          summary: isVi
            ? `Đã đối chiếu "${topic.slice(0, 42)}" trên ${matchedSources}/${scopedDocs.length} nguồn`
            : `Compared "${topic.slice(0, 42)}" across ${matchedSources}/${scopedDocs.length} sources`,
          bySource: grouped,
        };
      },
    }),

    inspect_course_mastery_and_weakspots: tool({
      description: isVi
        ? "Kiểm tra tổng quan độ thành thạo (mastery), các lỗ hổng kiến thức (weak spots), thẻ flashcard đến hạn, kế hoạch học tập và lịch sử bài thi thử của khóa học."
        : "Inspect course mastery score, weak spots, due flashcards, active study plan steps, and recent practice exam sessions.",
      inputSchema: z.object({}),
      execute: async () => {
        const db = getDb();
        const courseRow = db
          .select({
            studyPlanJson: schema.courses.studyPlanJson,
            knowledgeGraphJson: schema.courses.knowledgeGraphJson,
          })
          .from(schema.courses)
          .where(eq(schema.courses.id, course.id))
          .get();
        const exams = db
          .select({
            id: schema.courseExamSessions.id,
            createdAt: schema.courseExamSessions.createdAt,
            submittedAt: schema.courseExamSessions.submittedAt,
          })
          .from(schema.courseExamSessions)
          .where(eq(schema.courseExamSessions.courseId, course.id))
          .orderBy(desc(schema.courseExamSessions.createdAt))
          .limit(5)
          .all();
        const studyPlan = safeJsonParse<{
          steps?: Array<{ id: string; date: string; documentId: string; unitIndex: number; status: string; goal: string }>;
        } | null>(courseRow?.studyPlanJson, null);
        const kg = safeJsonParse<{
          concepts?: Array<{ name: string }>;
          contradictions?: Array<{ claim: string }>;
        } | null>(courseRow?.knowledgeGraphJson, null);

        return {
          ok: true,
          summary: isVi
            ? `Mastery ${course.mastery.overallScore ?? "—"}% · ${course.mastery.weakSpotCount} lỗ hổng · ${course.mastery.dueFlashcardsCount} thẻ đến hạn`
            : `Mastery ${course.mastery.overallScore ?? "—"}% · ${course.mastery.weakSpotCount} weak spots · ${course.mastery.dueFlashcardsCount} due cards`,
          examDate: course.examDate,
          mastery: course.mastery,
          studyPlanSteps: studyPlan?.steps?.slice(0, 12) ?? [],
          recentExams: exams,
          knowledgeGraphSummary: kg
            ? {
                conceptCount: kg.concepts?.length ?? 0,
                topConcepts: (kg.concepts ?? []).slice(0, 12).map((c) => c.name),
                contradictionCount: kg.contradictions?.length ?? 0,
              }
            : null,
        };
      },
    }),

    list_and_read_course_studio: tool({
      description: isVi
        ? "Liệt kê, tìm kiếm (theo từ khóa hoặc loại học liệu) hoặc đọc đầy đủ nội dung bất kỳ tài liệu nào trong Studio Học liệu (ghi chú, study guide, briefing, FAQ, bảng so sánh, mindmap Mermaid, slide deck, bảng dữ liệu, timeline, podcast audio, infographic, báo cáo tương tác). Hỗ trợ đọc tiếp tài liệu dài bằng offset."
        : "List, search (by keyword or kind), or read full content of any Course Studio item (notes, study guides, briefings, FAQs, comparisons, Mermaid mindmaps, slide decks, data tables, timelines, audio transcripts, infographics, interactive reports). Supports offset pagination for long items.",
      inputSchema: z.object({
        itemId: z.string().max(160).optional(),
        query: z.string().max(200).optional(),
        kind: z.string().max(60).optional(),
        offset: z.number().int().min(0).optional(),
        maxChars: z.number().int().min(500).max(24_000).optional(),
        limit: z.number().int().min(1).max(40).optional(),
      }),
      execute: async ({ itemId, query, kind, offset, maxChars, limit }) => {
        if (itemId) {
          const item = readCourseStudioItemContent({
            itemId,
            courseId: course.id,
            offset,
            maxChars,
          });
          if (!item) {
            return {
              ok: false,
              error: isVi ? "Không tìm thấy mục trong Studio Học liệu." : "Course Studio item not found.",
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
        }
        const items = listCourseStudioCatalog({
          courseId: course.id,
          query,
          kind,
          limit: limit ?? 25,
        });
        return {
          ok: true,
          summary: query
            ? isVi
              ? `Tìm thấy ${items.length} học liệu Studio khớp "${query.slice(0, 40)}"`
              : `Found ${items.length} Course Studio item(s) matching "${query.slice(0, 40)}"`
            : isVi
              ? `${items.length} mục trong Studio Học liệu`
              : `${items.length} Course Studio item(s)`,
          items,
        };
      },
    }),

    open_course_source_passage: tool({
      description: isVi
        ? "Mở trực tiếp một tài liệu nguồn (hoặc mở so sánh 2 nguồn song song) tại Document Stage đúng trang/mục để người dùng xem ngay."
        : "Open a course source passage (or two sources side-by-side) in the Course Document Stage at the exact unit.",
      inputSchema: z.object({
        documentId: z.string().min(1).max(160),
        unitIndex: z.number().int().min(1),
        query: z.string().max(200).optional(),
        compareDocumentId: z.string().max(160).optional(),
        compareUnitIndex: z.number().int().min(1).optional(),
        reason: z.string().max(180).optional(),
      }),
      execute: async ({ documentId, unitIndex, query, compareDocumentId, compareUnitIndex, reason }) => {
        if (!targetDocSet.has(documentId)) {
          return { ok: false, error: isVi ? "Tài liệu không thuộc khóa học." : "Document not in course." };
        }
        const title = docTitleMap.get(documentId) || "Document";
        return {
          ok: true,
          summary: isVi
            ? `Đã mở "${title}" tại mục ${unitIndex}`
            : `Opened "${title}" at unit ${unitIndex}`,
          __pwUiAction: {
            kind: "course_open_passage" as const,
            documentId,
            unitIndex,
            query,
            compareDocumentId: compareDocumentId && targetDocSet.has(compareDocumentId) ? compareDocumentId : undefined,
            compareUnitIndex,
            reason,
          },
        };
      },
    }),

    open_course_studio_panel: tool({
      description: isVi
        ? "Mở một khu vực trong Course Studio (exam, mastery, home, hoặc một mục Studio item cụ thể) khi người dùng yêu cầu."
        : "Open a Course Studio view (exam, mastery, home, or a specific Studio item) when requested.",
      inputSchema: z.object({
        view: z.enum(["home", "exam", "mastery", "item"]),
        itemId: z.string().max(160).optional(),
        focus: z.boolean().optional().default(true),
        reason: z.string().max(180).optional(),
      }),
      execute: async ({ view, itemId, focus, reason }) => ({
        ok: true,
        summary: isVi ? `Đã mở chế độ Studio: ${view}` : `Opened Studio view: ${view}`,
        __pwUiAction: {
          kind: "course_open_studio_view" as const,
          view,
          itemId,
          focus: focus ?? true,
          reason,
        },
      }),
    }),
  };

  if (allowWrites) {
    Object.assign(
      tools,
      buildCourseProposalTools({
        course,
        targetDocIds,
        targetDocSet,
        docTitleMap,
        citationRegistry,
        isVi,
      })
    );
  }

  return tools;
}
