import { tool } from "ai";
import { z } from "zod";
import {
  createNoteSchema,
  getNoteById,
  updateNoteSchema,
} from "@/features/notes/server";
import type { NoteAction } from "./note-actions";
import {
  booleanInput,
  categoryInput,
  cleanAliases,
  cleanBoolean,
  cleanCategory,
  cleanNoteTitle,
  cleanProperties,
  cleanTags,
  errorResult,
  listInput,
  markdownInput,
  propertiesInput,
  proposalResult,
  titleInput,
  validationMessage,
  MAX_NOTE_CHARS,
} from "./note-tool-utils";

const idSchema = z.string().trim().min(1).max(120);

export interface NoteWriteHelpersContext {
  vi: boolean;
  vault: boolean;
  documentId?: string;
  readScoped: (noteId: string) => ReturnType<typeof getNoteById> | null;
  proposal: (data: NoteAction) => ReturnType<typeof proposalResult>;
  fail: (message: string) => ReturnType<typeof errorResult>;
  unavailable: ReturnType<typeof errorResult>;
  fields: {
    category: typeof categoryInput;
    tags: typeof listInput;
    aliases: typeof listInput;
    properties: typeof propertiesInput;
    isPinned: typeof booleanInput;
  };
  location: Record<string, z.ZodTypeAny>;
}

type StoredNote = ReturnType<typeof getNoteById>;

function validateUpdateNoteBody(opts: {
  vi: boolean;
  noteContentLength: number;
  noteContent: string;
  append?: string;
  content?: string;
  replace?: { before: string; after: string };
}): string | null {
  const { vi, noteContentLength, noteContent, append, content, replace } = opts;
  if ([append, replace, content].filter((v) => v !== undefined).length > 1) {
    return vi
      ? "Chỉ dùng một thao tác nội dung: append, replace hoặc content."
      : "Use at most one body operation: append, replace or content.";
  }
  if (content !== undefined && !content.trim()) {
    return vi ? "Nội dung ghi chú đang trống." : "Note content is empty.";
  }
  if (content !== undefined && content.length > MAX_NOTE_CHARS) {
    return vi
      ? `Nội dung quá dài (${content.length}; tối đa ${MAX_NOTE_CHARS}).`
      : `Content too long (${content.length}; max ${MAX_NOTE_CHARS}).`;
  }
  if (append !== undefined && noteContentLength + 2 + append.length > MAX_NOTE_CHARS) {
    return vi
      ? `Ghi chú sau khi nối sẽ vượt ${MAX_NOTE_CHARS} ký tự. Hãy viết ghi chú mới hoặc rút gọn.`
      : `Appending would exceed ${MAX_NOTE_CHARS} characters. Create a new note or shorten the text.`;
  }
  const replaceAfter = replace?.after ?? "";
  if (replaceAfter.length > MAX_NOTE_CHARS) {
    return vi
      ? `Đoạn thay thế quá dài (tối đa ${MAX_NOTE_CHARS} ký tự).`
      : `Replacement text is too long (max ${MAX_NOTE_CHARS} chars).`;
  }
  if (
    replace &&
    (noteContent.split(replace.before).length !== 2 ||
      noteContentLength - replace.before.length + replaceAfter.length > MAX_NOTE_CHARS)
  ) {
    return vi
      ? "Đoạn cần thay phải khớp đúng một lần và kết quả không vượt quá 200.000 ký tự."
      : "The passage must match exactly once and the result must stay under 200,000 characters.";
  }
  return null;
}

function buildUpdateNotePatch(opts: {
  vi: boolean;
  vault: boolean;
  note: StoredNote;
  title?: string;
  category?: unknown;
  tags?: unknown;
  aliases?: unknown;
  properties?: unknown;
  isPinned?: unknown;
  content?: string;
  updateIncomingLinks?: boolean;
  folderId?: unknown;
  documentId?: unknown;
  unitIndex?: unknown;
}): { patch: Record<string, unknown> } | { error: string } {
  const { vi, vault, note } = opts;
  const patch: Record<string, unknown> = {};
  if (opts.title !== undefined) {
    const cleanTitle = cleanNoteTitle(opts.title);
    if (!cleanTitle) return { error: vi ? "Tiêu đề không hợp lệ." : "Invalid title." };
    patch.title = cleanTitle;
  }
  if (opts.category !== undefined && opts.category !== null) {
    patch.category = cleanCategory(opts.category, note.category);
  }
  if (opts.tags !== undefined) patch.tags = cleanTags(opts.tags);
  if (opts.aliases !== undefined) patch.aliases = cleanAliases(opts.aliases);
  if (opts.properties !== undefined) {
    patch.properties = cleanProperties(opts.properties);
  }
  if (opts.isPinned !== undefined) {
    const pinned = cleanBoolean(opts.isPinned);
    if (pinned !== undefined) patch.isPinned = pinned;
  }
  if (opts.folderId !== undefined) patch.folderId = opts.folderId;
  if (opts.documentId !== undefined) patch.documentId = opts.documentId;
  if (opts.unitIndex !== undefined) patch.unitIndex = opts.unitIndex;
  if (opts.content !== undefined) patch.content = opts.content;
  if (vault && opts.updateIncomingLinks !== undefined) {
    patch.updateIncomingLinks = opts.updateIncomingLinks;
  }
  return { patch };
}

export function buildCreateNoteTool(ctx: NoteWriteHelpersContext) {
  const { vi, documentId, proposal, fail, fields, location } = ctx;
  return tool({
    description: vi
      ? "Soạn ghi chú mới đầy đủ bằng Markdown, hỗ trợ [[liên kết]], công thức, checklist và Mermaid. Chờ người dùng lưu. Nội dung tối đa 200.000 ký tự; thuộc tính dùng dạng [{key, value}]."
      : "Draft a complete Markdown note with [[wikilinks]], math, checklists and Mermaid. Requires user approval. Up to 200,000 characters; properties are [{key, value}].",
    inputSchema: z.object({
      title: titleInput,
      contentMarkdown: markdownInput,
      ...fields,
      ...location,
    }),
    execute: async ({
      title,
      contentMarkdown,
      properties,
      category,
      tags,
      aliases,
      isPinned,
      ...rest
    }) => {
      const cleanTitle = cleanNoteTitle(title);
      if (!cleanTitle) {
        return fail(vi ? "Thiếu tiêu đề ghi chú." : "Note title is required.");
      }
      if (!contentMarkdown.trim()) {
        return fail(vi ? "Nội dung ghi chú đang trống." : "Note content is empty.");
      }
      if (contentMarkdown.length > MAX_NOTE_CHARS) {
        return fail(
          vi
            ? `Nội dung quá dài (${contentMarkdown.length} ký tự; tối đa ${MAX_NOTE_CHARS}). Hãy chia thành nhiều ghi chú.`
            : `Content too long (${contentMarkdown.length} chars; max ${MAX_NOTE_CHARS}). Split it into multiple notes.`
        );
      }
      try {
        const restRecord = rest as {
          documentId?: string | null;
          folderId?: string | null;
          unitIndex?: number | null;
        };
        const input = createNoteSchema.parse({
          category: cleanCategory(category ?? "key_idea"),
          tags: cleanTags(tags),
          aliases: cleanAliases(aliases),
          properties: cleanProperties(properties),
          isPinned: cleanBoolean(isPinned) ?? false,
          documentId: documentId ?? restRecord.documentId ?? null,
          folderId: restRecord.folderId ?? null,
          unitIndex: restRecord.unitIndex ?? null,
          title: cleanTitle,
          content: contentMarkdown,
        });
        return proposal({
          kind: "create_note",
          title: cleanTitle,
          contentMarkdown,
          category: input.category,
          aliases: input.aliases,
          isPinned: input.isPinned || undefined,
          folderId: input.folderId ?? undefined,
          documentId: input.documentId ?? undefined,
          properties: input.properties,
          tags: input.tags,
          unitIndex: input.documentId ? input.unitIndex : null,
        });
      } catch (err) {
        return fail(validationMessage(err));
      }
    },
  });
}

export function buildUpdateNoteTool(ctx: NoteWriteHelpersContext) {
  const { vi, vault, readScoped, proposal, fail, unavailable, fields, location } = ctx;
  return tool({
    description: vi
      ? "Sửa ghi chú đã đọc. append nối thêm, replace thay đúng một đoạn, content viết lại toàn bộ. Các trường bỏ qua được giữ nguyên. Danh sách và thuộc tính thay toàn bộ."
      : "Edit a read note. Use append, replace a unique passage, or content to rewrite the entire body. Omitted fields are preserved. Lists and properties replace existing values.",
    inputSchema: z.object({
      noteId: idSchema,
      updatedAt: z.union([z.number(), z.string()]),
      title: titleInput.optional(),
      append: markdownInput.optional(),
      content: markdownInput.optional(),
      replace: z
        .object({
          before: markdownInput,
          after: z.string().max(MAX_NOTE_CHARS * 2),
        })
        .optional(),
      ...fields,
      ...location,
      ...(vault ? { updateIncomingLinks: z.boolean().optional() } : {}),
    }),
    execute: async ({
      noteId,
      updatedAt,
      title,
      append,
      content,
      replace,
      properties,
      category,
      tags,
      aliases,
      isPinned,
      updateIncomingLinks,
      ...rest
    }) => {
      const note = readScoped(noteId);
      if (!note) return unavailable;
      const expectedUpdatedAt = Number(updatedAt);
      if (!Number.isInteger(expectedUpdatedAt)) {
        return fail("updatedAt must be an integer timestamp.");
      }
      if (expectedUpdatedAt !== note.updatedAt) {
        return fail(
          vi
            ? "Ghi chú đã thay đổi. Hãy đọc lại ghi chú để lấy updatedAt mới nhất."
            : "The note changed. Read it again to get the latest updatedAt."
        );
      }

      const bodyErr = validateUpdateNoteBody({
        vi,
        noteContentLength: note.content.length,
        noteContent: note.content,
        append,
        content,
        replace,
      });
      if (bodyErr) return fail(bodyErr);

      const restRecord = rest as {
        folderId?: string | null;
        documentId?: string | null;
        unitIndex?: number | null;
      };
      const patchRes = buildUpdateNotePatch({
        vi,
        vault,
        note,
        title,
        category,
        tags,
        aliases,
        properties,
        isPinned,
        content,
        updateIncomingLinks: typeof updateIncomingLinks === "boolean" ? updateIncomingLinks : undefined,
        folderId: restRecord.folderId,
        documentId: restRecord.documentId,
        unitIndex: restRecord.unitIndex,
      });
      if ("error" in patchRes) return fail(patchRes.error);

      try {
        const changes = updateNoteSchema.parse(patchRes.patch);
        if (!append && !replace && Object.keys(changes).length === 0) {
          return fail(
            vi ? "Cần chỉ rõ nội dung hoặc trường cần thay đổi." : "Specify at least one change."
          );
        }
        return proposal({
          kind: "update_note",
          noteId,
          title: note.title,
          expectedUpdatedAt,
          changes,
          append,
          replace,
        });
      } catch (err) {
        return fail(validationMessage(err));
      }
    },
  });
}

export function buildDeleteNoteTool(ctx: NoteWriteHelpersContext) {
  const { vi, readScoped, proposal, fail, unavailable } = ctx;
  return tool({
    description: vi
      ? "Đề xuất xóa một ghi chú (cần người dùng duyệt). Chỉ dùng khi người dùng yêu cầu rõ ràng; đọc ghi chú trước và truyền đúng updatedAt."
      : "Propose deleting a note (requires user approval). Use only when the user explicitly asks; read the note first and pass the latest updatedAt.",
    inputSchema: z.object({
      noteId: idSchema,
      updatedAt: z.union([z.number(), z.string()]),
    }),
    execute: async ({ noteId, updatedAt }) => {
      const note = readScoped(noteId);
      if (!note) return unavailable;
      const expectedUpdatedAt = Number(updatedAt);
      if (!Number.isInteger(expectedUpdatedAt)) {
        return fail("updatedAt must be an integer timestamp.");
      }
      if (expectedUpdatedAt !== note.updatedAt) {
        return fail(
          vi
            ? "Ghi chú đã thay đổi. Hãy đọc lại trước khi xóa."
            : "The note changed. Read it again before deleting."
        );
      }
      return proposal({
        kind: "delete_note",
        noteId,
        title: note.title || (vi ? "Ghi chú" : "Note"),
        expectedUpdatedAt,
      });
    },
  });
}
