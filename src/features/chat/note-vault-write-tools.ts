import { tool, type ToolSet } from "ai";
import { z } from "zod";
import type { JsonCanvasData } from "@/contracts";
import {
  dailyNoteSchema,
  getLocalDateKey,
  getNoteCanvasById,
  listNoteFolders,
  updateCanvasSchema,
  updateFolderSchema,
} from "@/features/notes/server";
import type { NoteAction } from "./note-actions";
import {
  cleanNoteTitle,
  errorResult,
  markdownInput,
  proposalResult,
  titleInput,
  validationMessage,
  MAX_NOTE_CHARS,
} from "./note-tool-utils";

const id = z.string().trim().min(1).max(120);
const cardsInput = z
  .array(z.string().min(1).max(1500))
  .min(1)
  .max(24)
  .optional();
const connectionsInput = z
  .array(
    z.object({
      from: z.number().int().positive(),
      to: z.number().int().positive(),
      label: id.optional(),
    })
  )
  .max(48)
  .optional();
type CanvasConnection = { from: number; to: number; label?: string };

function canvasFromCards(
  cards: string[],
  connections: CanvasConnection[] = [],
  vi = false
): { data: JsonCanvasData } | { error: string } {
  const texts = cards.map((card) => card.trim());
  if (texts.some((text) => !text)) {
    return {
      error: vi ? "Có thẻ Canvas đang trống." : "A canvas card is empty.",
    };
  }
  if (
    connections.some(
      (c) => c.from > texts.length || c.to > texts.length || c.from === c.to
    )
  ) {
    return {
      error: vi
        ? "Kết nối Canvas tham chiếu thẻ không hợp lệ."
        : "Canvas connection points to an invalid card.",
    };
  }
  return {
    data: {
      nodes: texts.map((text, i) => ({
        id: String(i + 1),
        type: "text",
        text,
        x: (i % 3) * 400,
        y: Math.floor(i / 3) * 320,
        width: 320,
        height: 240,
      })),
      edges: connections.map(({ from, to, label }, i) => ({
        id: `edge-${i}`,
        fromNode: String(from),
        toNode: String(to),
        label,
        toEnd: "arrow",
      })),
    },
  };
}

export function buildNoteVaultWriteTools(opts: { vi: boolean }): ToolSet {
  const { vi } = opts;
  const tools: ToolSet = {};
  const proposal = (data: NoteAction) => proposalResult(data, vi);
  const fail = (message: string) => errorResult(message);

  tools.propose_daily_note = tool({
    description: vi
      ? "Đề xuất nối vào nhật ký học tập theo ngày, tạo nếu chưa có."
      : "Propose appending to a daily journal, creating it if needed.",
    inputSchema: z.object({
      date: dailyNoteSchema.shape.date,
      contentMarkdown: markdownInput,
    }),
    execute: async ({ date, contentMarkdown }) => {
      if (contentMarkdown.length > MAX_NOTE_CHARS) {
        return fail(
          vi
            ? `Nội dung quá dài (tối đa ${MAX_NOTE_CHARS} ký tự).`
            : `Content too long (max ${MAX_NOTE_CHARS} chars).`
        );
      }
      return proposal({
        kind: "daily_note",
        title: date ?? getLocalDateKey(),
        contentMarkdown,
      });
    },
  });

  tools.propose_create_folder = tool({
    description: vi
      ? "Đề xuất tạo thư mục ghi chú."
      : "Propose creating a note folder.",
    inputSchema: z.object({
      name: titleInput,
      parentId: id.nullable().optional(),
    }),
    execute: async ({ name, parentId }) => {
      const cleanName = cleanNoteTitle(name, 120);
      if (!cleanName) {
        return fail(vi ? "Tên thư mục không hợp lệ." : "Invalid folder name.");
      }
      return proposal({
        kind: "create_folder",
        title: cleanName,
        parentId: parentId ?? null,
      });
    },
  });

  tools.propose_update_folder = tool({
    description: vi
      ? "Đề xuất đổi tên, di chuyển hoặc cập nhật biểu tượng/thứ tự thư mục."
      : "Propose renaming, moving or updating a folder's icon or order.",
    inputSchema: z.object({
      folderId: id,
      name: titleInput.optional(),
      parentId: id.nullable().optional(),
      icon: z.string().max(200).nullable().optional(),
      sortOrder: z.union([z.number(), z.string(), z.null()]).optional(),
    }),
    execute: async ({ folderId, name, parentId, icon, sortOrder }) => {
      const folder = listNoteFolders().find((f) => f.id === folderId);
      if (!folder) return fail("Folder not found");
      const changes: {
        name?: string;
        parentId?: string | null;
        icon?: string;
        sortOrder?: number;
      } = {};
      if (name !== undefined) {
        const cleanName = cleanNoteTitle(name, 120);
        if (!cleanName) {
          return fail(vi ? "Tên thư mục không hợp lệ." : "Invalid folder name.");
        }
        changes.name = cleanName;
      }
      if (parentId !== undefined) changes.parentId = parentId;
      if (icon !== undefined) changes.icon = String(icon ?? "").slice(0, 24);
      if (
        sortOrder !== undefined &&
        sortOrder !== null &&
        String(sortOrder).trim() !== ""
      ) {
        const order = Number(sortOrder);
        if (!Number.isInteger(order)) {
          return fail("sortOrder must be an integer.");
        }
        changes.sortOrder = order;
      }
      if (Object.keys(changes).length === 0) {
        return fail(
          vi ? "Cần chỉ rõ thay đổi cho thư mục." : "Specify at least one change."
        );
      }
      try {
        updateFolderSchema.parse(changes);
        return proposal({
          kind: "update_folder",
          folderId,
          title: folder.name,
          changes,
        });
      } catch (err) {
        return fail(validationMessage(err));
      }
    },
  });

  tools.propose_delete_folder = tool({
    description: vi
      ? "Đề xuất xóa thư mục; ghi chú và thư mục con được chuyển lên thư mục cha."
      : "Propose deleting a folder; notes and child folders move to its parent.",
    inputSchema: z.object({ folderId: id }),
    execute: async ({ folderId }) => {
      const folder = listNoteFolders().find((f) => f.id === folderId);
      if (!folder) return fail("Folder not found");
      return proposal({
        kind: "delete_folder",
        folderId,
        title: folder.name,
      });
    },
  });

  tools.propose_create_canvas = tool({
    description: vi
      ? "Soạn Canvas các thẻ Markdown. Nối bằng chỉ số bắt đầu từ 1."
      : "Draft a Canvas of Markdown cards with 1-based connections.",
    inputSchema: z.object({
      title: titleInput,
      folderId: id.nullable().optional(),
      cards: z.array(z.string().min(1).max(1500)).min(1).max(24),
      connections: connectionsInput,
    }),
    execute: async ({ title, folderId, cards, connections = [] }) => {
      const cleanTitle = cleanNoteTitle(title, 200);
      if (!cleanTitle) {
        return fail(vi ? "Tiêu đề Canvas không hợp lệ." : "Invalid canvas title.");
      }
      const built = canvasFromCards(cards, connections, vi);
      if ("error" in built) return fail(built.error);
      return proposal({
        kind: "create_canvas",
        title: cleanTitle,
        folderId: folderId ?? null,
        data: built.data,
      });
    },
  });

  tools.propose_update_canvas = tool({
    description: vi
      ? "Đề xuất sửa Canvas đã đọc: đổi tên, chuyển thư mục, hoặc thay toàn bộ nội dung bằng cards/connections hoặc data JSON Canvas. Truyền đúng updatedAt."
      : "Propose editing a read canvas: rename, move, or replace content via cards/connections or raw JSON Canvas data. Pass the latest updatedAt.",
    inputSchema: z.object({
      canvasId: id,
      updatedAt: z.union([z.number(), z.string()]).optional(),
      expectedUpdatedAt: z.union([z.number(), z.string()]).optional(),
      title: titleInput.optional(),
      folderId: id.nullable().optional(),
      cards: cardsInput,
      connections: connectionsInput,
      data: z.unknown().optional(),
    }),
    execute: async ({
      canvasId,
      updatedAt,
      expectedUpdatedAt,
      title,
      folderId,
      cards,
      connections,
      data,
    }) => {
      let canvas;
      try {
        canvas = getNoteCanvasById(canvasId);
      } catch {
        return fail("Canvas not found");
      }
      const rawExpected = updatedAt ?? expectedUpdatedAt;
      const expected =
        rawExpected !== undefined && String(rawExpected).trim() !== ""
          ? Number(rawExpected)
          : Number.NaN;
      if (!Number.isInteger(expected) || expected !== canvas.updatedAt) {
        return fail(
          vi
            ? "Canvas đã thay đổi. Hãy đọc lại để lấy updatedAt mới nhất."
            : "The canvas changed. Read it again for the latest updatedAt."
        );
      }
      if (data !== undefined && cards !== undefined) {
        return fail(
          vi
            ? "Chỉ dùng một trong hai: data hoặc cards/connections."
            : "Use either data or cards/connections, not both."
        );
      }
      const changes: {
        title?: string;
        folderId?: string | null;
        data?: JsonCanvasData;
      } = {};
      if (title !== undefined) {
        const cleanTitle = cleanNoteTitle(title, 200);
        if (!cleanTitle) {
          return fail(
            vi ? "Tiêu đề Canvas không hợp lệ." : "Invalid canvas title."
          );
        }
        changes.title = cleanTitle;
      }
      if (folderId !== undefined) changes.folderId = folderId;
      if (cards !== undefined) {
        const built = canvasFromCards(cards, connections ?? [], vi);
        if ("error" in built) return fail(built.error);
        changes.data = built.data;
      } else if (data !== undefined) {
        let parsedData: unknown = data;
        if (typeof data === "string") {
          try {
            parsedData = JSON.parse(data);
          } catch {
            return fail(
              vi
                ? "data phải là đối tượng JSON Canvas hợp lệ."
                : "data must be a valid JSON Canvas object."
            );
          }
        }
        changes.data = parsedData as JsonCanvasData;
      }
      if (Object.keys(changes).length === 0) {
        return fail(
          vi ? "Cần chỉ rõ thay đổi cho Canvas." : "Specify at least one change."
        );
      }
      try {
        const parsed = updateCanvasSchema.parse(changes);
        return proposal({
          kind: "update_canvas",
          canvasId,
          title: canvas.title,
          expectedUpdatedAt: expected,
          changes: parsed,
        });
      } catch (err) {
        return fail(validationMessage(err));
      }
    },
  });

  tools.propose_delete_canvas = tool({
    description: vi
      ? "Đề xuất xóa Canvas (cần người dùng duyệt). Đọc Canvas trước và truyền đúng updatedAt."
      : "Propose deleting a canvas (requires user approval). Read it first and pass the latest updatedAt.",
    inputSchema: z.object({
      canvasId: id,
      updatedAt: z.union([z.number(), z.string()]),
    }),
    execute: async ({ canvasId, updatedAt }) => {
      let canvas;
      try {
        canvas = getNoteCanvasById(canvasId);
      } catch {
        return fail("Canvas not found");
      }
      const expected = Number(updatedAt);
      if (!Number.isInteger(expected) || expected !== canvas.updatedAt) {
        return fail(
          vi
            ? "Canvas đã thay đổi. Hãy đọc lại trước khi xóa."
            : "The canvas changed. Read it again before deleting."
        );
      }
      return proposal({
        kind: "delete_canvas",
        canvasId,
        title: canvas.title,
        expectedUpdatedAt: expected,
      });
    },
  });

  return tools;
}
