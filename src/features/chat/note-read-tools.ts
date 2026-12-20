import { tool, type ToolSet } from "ai";
import { z } from "zod";
import type { NoteItem } from "@/contracts";
import { listNotesAndHighlights } from "@/features/notes/server";
import {
  booleanInput,
  categoryInput,
  cleanBoolean,
  errorResult,
  normalizeNoteCategory,
} from "./note-tool-utils";

const id = z.string().trim().min(1).max(120);

export function buildNoteReadTools(opts: {
  vi: boolean;
  vault: boolean;
  documentId?: string;
  readScoped: (noteId: string) => NoteItem | null;
}): ToolSet {
  const { vi, vault, documentId, readScoped } = opts;
  const tools: ToolSet = {};
  const fail = (message: string) => errorResult(message);
  const unavailable = fail(vi ? "Không tìm thấy ghi chú." : "Note not found.");

  tools.search_user_notes = tool({
    description: vi
      ? "Tìm theo nội dung, tên, bí danh, thẻ hoặc phân loại. Để trống để xem gần đây."
      : "Find notes by text, title, alias, tag or category. Omit query for recent notes.",
    inputSchema: z.object({
      query: z.string().max(2000).nullable().optional(),
      tag: z.string().max(200).nullable().optional(),
      category: categoryInput,
      pinnedOnly: booleanInput,
      ...(vault ? { folderId: id.optional() } : {}),
      limit: z.union([z.number(), z.string(), z.null()]).optional(),
    }),
    execute: async ({ query, tag, category, pinnedOnly, folderId, limit }) => {
      const hasLimit =
        limit !== undefined && limit !== null && String(limit).trim() !== "";
      const parsedLimit = hasLimit ? Number(limit) : Number.NaN;
      const take = Number.isFinite(parsedLimit)
        ? Math.max(1, Math.min(10, Math.floor(parsedLimit)))
        : 6;
      const pinned = cleanBoolean(pinnedOnly);
      const { notes } = listNotesAndHighlights({
        documentId,
        q: query?.trim() || undefined,
        tag: tag?.trim() || undefined,
        category: normalizeNoteCategory(category),
        pinnedOnly: pinned === true ? true : undefined,
        folderId: vault && typeof folderId === "string" ? folderId : undefined,
      });
      const hits = notes.slice(0, take).map((n) => ({
        id: n.id,
        title: n.title,
        snippet: n.content.slice(0, 380),
        tags: n.tags,
        category: n.category,
        isPinned: n.isPinned,
        folderId: n.folderId,
        documentId: n.documentId,
        unitIndex: n.unitIndex,
        updatedAt: n.updatedAt,
      }));
      return {
        summary: vi ? `${hits.length} ghi chú` : `${hits.length} notes`,
        hits,
      };
    },
  });

  tools.read_user_note = tool({
    description: vi
      ? "Đọc ghi chú theo ID, dùng nextOffset để đọc tiếp. Xem phiên bản updatedAt trước khi sửa."
      : "Read a note by ID. Continue at nextOffset. Check updatedAt before editing.",
    inputSchema: z.object({
      noteId: id,
      offset: z.union([z.number(), z.string(), z.null()]).optional(),
    }),
    execute: async ({ noteId, offset }) => {
      const note = readScoped(noteId);
      if (!note) return unavailable;
      const parsedOffset = Number(offset);
      const start = Number.isFinite(parsedOffset)
        ? Math.max(0, Math.floor(parsedOffset))
        : 0;
      const end = start + 16_000;
      return {
        ...note,
        ok: true,
        summary: note.title || "Note",
        content: note.content.slice(start, end),
        nextOffset: end < note.content.length ? end : null,
      };
    },
  });

  return tools;
}
