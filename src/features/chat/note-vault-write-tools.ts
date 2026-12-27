import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { dailyNoteSchema, getLocalDateKey } from "@/features/notes/server";
import type { NoteAction } from "./note-actions";
import {
  cleanNoteTitle,
  errorResult,
  markdownInput,
  proposalResult,
  titleInput,
  MAX_NOTE_CHARS,
} from "./note-tool-utils";
import {
  buildCreateCanvasTool,
  buildDeleteCanvasTool,
  buildDeleteFolderTool,
  buildUpdateCanvasTool,
  buildUpdateFolderTool,
  type VaultWriteCtx,
} from "./note-vault-write-toolsHelpers";

const id = z.string().trim().min(1).max(120);

function buildDailyNoteTool({ vi, proposal, fail }: VaultWriteCtx) {
  return tool({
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
}

function buildCreateFolderTool({ vi, proposal, fail }: VaultWriteCtx) {
  return tool({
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
}

export function buildNoteVaultWriteTools(opts: { vi: boolean }): ToolSet {
  const { vi } = opts;
  const ctx: VaultWriteCtx = {
    vi,
    proposal: (data: NoteAction) => proposalResult(data, vi),
    fail: (message: string) => errorResult(message),
  };

  return {
    propose_daily_note: buildDailyNoteTool(ctx),
    propose_create_folder: buildCreateFolderTool(ctx),
    propose_update_folder: buildUpdateFolderTool(ctx),
    propose_delete_folder: buildDeleteFolderTool(ctx),
    propose_create_canvas: buildCreateCanvasTool(ctx),
    propose_update_canvas: buildUpdateCanvasTool(ctx),
    propose_delete_canvas: buildDeleteCanvasTool(ctx),
  };
}
