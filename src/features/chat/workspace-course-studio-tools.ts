import { tool, type ToolSet } from "ai";
import { z } from "zod";
import {
  listCourseStudioCatalog,
  readCourseStudioItemContent,
} from "@/lib/learning/course-studio-reader";

export function buildWorkspaceCourseStudioTools(isVi: boolean): ToolSet {
  return {
    search_course_studio_items: tool({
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
    }),

    read_course_studio_item: tool({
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
    }),
  };
}
