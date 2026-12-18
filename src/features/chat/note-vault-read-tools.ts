import { tool, type ToolSet } from "ai";
import { z } from "zod";
import {
  buildVaultGraph,
  dailyNoteSchema,
  getDailyNoteByDate,
  getLocalDateKey,
  getNoteBacklinksAndOutgoing,
  getNoteCanvasById,
  listNoteCanvases,
  listNoteFolders,
  listNotesAndHighlights,
} from "@/features/notes/server";
import { errorResult } from "./note-tool-utils";

const id = z.string().trim().min(1).max(120);

export function buildNoteVaultReadTools(opts: {
  vi: boolean;
  library: boolean;
}): ToolSet {
  const { vi, library } = opts;
  const tools: ToolSet = {};
  const fail = (message: string) => errorResult(message);

  tools.inspect_note_vault = tool({
    description: vi
      ? "Xem thư mục, Canvas, liên kết hai chiều và đồ thị quanh một ghi chú. Không có tham số để xem toàn bộ kho."
      : "List folders and canvases, inspect backlinks and graph around a note. Omit arguments to list the vault.",
    inputSchema: z.object({
      noteId: id.optional(),
      canvasId: id.optional(),
    }),
    execute: async ({ noteId, canvasId }) => {
      try {
        const folders = listNoteFolders().slice(0, 100);
        const canvases = listNoteCanvases();
        if (canvasId) {
          const canvas = canvases.find((c) => c.id === canvasId);
          return canvas
            ? {
                ok: true,
                summary: canvas.title,
                canvasId: canvas.id,
                title: canvas.title,
                folderId: canvas.folderId,
                updatedAt: canvas.updatedAt,
                data: JSON.stringify(canvas.data).slice(0, 12_000),
              }
            : fail("Canvas not found");
        }
        if (!noteId) {
          return {
            folders,
            canvases: canvases.slice(0, 80).map((c) => ({
              id: c.id,
              title: c.title,
              folderId: c.folderId,
              updatedAt: c.updatedAt,
              nodeCount: c.data.nodes.length,
              edgeCount: c.data.edges.length,
            })),
          };
        }
        const links = getNoteBacklinksAndOutgoing(noteId);
        const graph = buildVaultGraph({ centerNoteId: noteId, depth: 1 });
        return {
          backlinks: links.linkedMentions.slice(0, 12),
          outgoing: links.outgoingLinks.slice(0, 20),
          unlinked: links.unlinkedMentions.slice(0, 8),
          neighbors: graph.nodes.slice(0, 30),
        };
      } catch {
        return fail("Note not found");
      }
    },
  });

  tools.read_note_canvas = tool({
    description: vi
      ? "Đọc Canvas theo ID (thẻ, kết nối, vị trí, updatedAt). Dùng trước khi sửa Canvas."
      : "Read a canvas by ID (cards, connections, positions, updatedAt). Use before editing a canvas.",
    inputSchema: z.object({ canvasId: id }),
    execute: async ({ canvasId }) => {
      try {
        const canvas = getNoteCanvasById(canvasId);
        let truncated = false;
        const nodes = canvas.data.nodes.map((node) => {
          const text = node.text ?? "";
          if (text.length > 4000) truncated = true;
          return { ...node, text: text.slice(0, 4000) };
        });
        return {
          ok: true,
          summary: canvas.title,
          canvasId: canvas.id,
          title: canvas.title,
          folderId: canvas.folderId,
          updatedAt: canvas.updatedAt,
          nodeCount: canvas.data.nodes.length,
          edgeCount: canvas.data.edges.length,
          data: { nodes, edges: canvas.data.edges },
          truncated,
        };
      } catch {
        return fail("Canvas not found");
      }
    },
  });

  tools.read_daily_note = tool({
    description: vi
      ? "Đọc nhật ký học tập của một ngày (mặc định hôm nay) nếu đã có, không tự tạo mới."
      : "Read the study journal for a date (default today) if it exists; never creates one.",
    inputSchema: z.object({ date: dailyNoteSchema.shape.date }),
    execute: async ({ date }) => {
      const dateKey = date ?? getLocalDateKey();
      const note = getDailyNoteByDate(dateKey);
      if (!note) {
        return { ok: true, exists: false, date: dateKey };
      }
      return {
        ok: true,
        exists: true,
        date: dateKey,
        note: {
          id: note.id,
          title: note.title,
          updatedAt: note.updatedAt,
          folderId: note.folderId,
          content: note.content.slice(0, 4000),
        },
      };
    },
  });

  if (library) {
    tools.search_highlights = tool({
      description: vi
        ? "Tìm đoạn tô sáng để tổng hợp ghi chú."
        : "Find highlights for note synthesis.",
      inputSchema: z.object({
        documentId: id.optional(),
        query: z.string().max(300).optional(),
      }),
      execute: async ({ documentId, query }) => {
        const { highlights } = listNotesAndHighlights({
          documentId,
          q: query,
          includeHighlights: true,
        });
        return {
          highlights: highlights?.slice(0, 12).map((h) => ({
            documentId: h.documentId,
            unitIndex: h.unitIndex,
            color: h.color,
            text: h.selectedText.slice(0, 600),
            note: h.note.slice(0, 300),
          })),
        };
      },
    });
  }

  return tools;
}
