import { tool, type ToolSet } from "ai";
import { z } from "zod";
import {
  listCourseStudioCatalog,
  readCourseStudioItemContent,
} from "@/lib/learning/course-studio-reader";

export interface BuildCourseStudioUiToolsOptions {
  courseId: string;
  targetDocSet: Set<string>;
  docTitleMap: Map<string, string>;
  isVi: boolean;
}

export function buildCourseStudioUiTools(
  opts: BuildCourseStudioUiToolsOptions
): ToolSet {
  const { courseId, targetDocSet, docTitleMap, isVi } = opts;

  return {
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
            courseId,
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
          courseId,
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
}
