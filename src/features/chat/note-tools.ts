import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { createNoteSchema, getNoteById, updateNoteSchema } from "@/features/notes/server";
import type { NoteAction } from "./note-actions";
import { buildNoteReadTools } from "./note-read-tools";
import { buildNoteVaultReadTools } from "./note-vault-read-tools";
import { buildNoteVaultWriteTools } from "./note-vault-write-tools";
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

const id = z.string().trim().min(1).max(120);

export interface BuildNoteToolsOptions {
  locale: "vi" | "en";
  read: boolean;
  write: boolean;
  library?: boolean;
  documentId?: string;
  totalUnits?: number;
}

export function buildNoteTools(opts: BuildNoteToolsOptions): ToolSet {
  const { documentId, read, write } = opts;
  const vi = opts.locale === "vi";
  const tools: ToolSet = {};
  const vault = read && !documentId;
  const location = {
    ...(vault ? { folderId: id.nullable().optional() } : {}),
    ...(!documentId && opts.library ? { documentId: id.nullable().optional() } : {}),
    ...(documentId || opts.library
      ? {
          unitIndex: z
            .number()
            .int()
            .positive()
            .max(Math.max(1, opts.totalUnits ?? 1_000_000))
            .nullable()
            .optional(),
        }
      : {}),
  };
  const fields = {
    category: categoryInput,
    tags: listInput,
    aliases: listInput,
    properties: propertiesInput,
    isPinned: booleanInput,
  };
  const proposal = (data: NoteAction) => proposalResult(data, vi);
  const fail = (message: string) => errorResult(message);
  const unavailable = fail(vi ? "Không tìm thấy ghi chú." : "Note not found.");
  const readScoped = (noteId: string) => {
    try {
      const note = getNoteById(noteId);
      return documentId && note.documentId !== documentId ? null : note;
    } catch {
      return null;
    }
  };

  if (read) {
    Object.assign(
      tools,
      buildNoteReadTools({ vi, vault, documentId, readScoped })
    );
  }

  if (vault) {
    Object.assign(
      tools,
      buildNoteVaultReadTools({ vi, library: Boolean(opts.library) })
    );
  }

  if (!write) return tools;

  tools.propose_create_note = tool({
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
        return fail(
          vi ? "Nội dung ghi chú đang trống." : "Note content is empty."
        );
      }
      if (contentMarkdown.length > MAX_NOTE_CHARS) {
        return fail(
          vi
            ? `Nội dung quá dài (${contentMarkdown.length} ký tự; tối đa ${MAX_NOTE_CHARS}). Hãy chia thành nhiều ghi chú.`
            : `Content too long (${contentMarkdown.length} chars; max ${MAX_NOTE_CHARS}). Split it into multiple notes.`
        );
      }
      try {
        const input = createNoteSchema.parse({
          category: cleanCategory(category ?? "key_idea"),
          tags: cleanTags(tags),
          aliases: cleanAliases(aliases),
          properties: cleanProperties(properties),
          isPinned: cleanBoolean(isPinned) ?? false,
          documentId: documentId ?? rest.documentId ?? null,
          folderId: rest.folderId ?? null,
          unitIndex: rest.unitIndex ?? null,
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

  if (!read) return tools;

  tools.propose_update_note = tool({
    description: vi
      ? "Sửa ghi chú đã đọc. append nối thêm, replace thay đúng một đoạn, content viết lại toàn bộ. Các trường bỏ qua được giữ nguyên. Danh sách và thuộc tính thay toàn bộ."
      : "Edit a read note. Use append, replace a unique passage, or content to rewrite the entire body. Omitted fields are preserved. Lists and properties replace existing values.",
    inputSchema: z.object({
      noteId: id,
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
      if ([append, replace, content].filter((v) => v !== undefined).length > 1) {
        return fail(
          vi
            ? "Chỉ dùng một thao tác nội dung: append, replace hoặc content."
            : "Use at most one body operation: append, replace or content."
        );
      }
      if (content !== undefined && !content.trim()) {
        return fail(
          vi ? "Nội dung ghi chú đang trống." : "Note content is empty."
        );
      }
      if (content !== undefined && content.length > MAX_NOTE_CHARS) {
        return fail(
          vi
            ? `Nội dung quá dài (${content.length}; tối đa ${MAX_NOTE_CHARS}).`
            : `Content too long (${content.length}; max ${MAX_NOTE_CHARS}).`
        );
      }
      if (
        append !== undefined &&
        note.content.length + 2 + append.length > MAX_NOTE_CHARS
      ) {
        return fail(
          vi
            ? `Ghi chú sau khi nối sẽ vượt ${MAX_NOTE_CHARS} ký tự. Hãy viết ghi chú mới hoặc rút gọn.`
            : `Appending would exceed ${MAX_NOTE_CHARS} characters. Create a new note or shorten the text.`
        );
      }
      const replaceAfter = replace?.after ?? "";
      if (replaceAfter.length > MAX_NOTE_CHARS) {
        return fail(
          vi
            ? `Đoạn thay thế quá dài (tối đa ${MAX_NOTE_CHARS} ký tự).`
            : `Replacement text is too long (max ${MAX_NOTE_CHARS} chars).`
        );
      }
      if (
        replace &&
        (note.content.split(replace.before).length !== 2 ||
          note.content.length - replace.before.length + replaceAfter.length >
            MAX_NOTE_CHARS)
      ) {
        return fail(
          vi
            ? "Đoạn cần thay phải khớp đúng một lần và kết quả không vượt quá 200.000 ký tự."
            : "The passage must match exactly once and the result must stay under 200,000 characters."
        );
      }

      const patch: Record<string, unknown> = {};
      if (title !== undefined) {
        const cleanTitle = cleanNoteTitle(title);
        if (!cleanTitle) {
          return fail(vi ? "Tiêu đề không hợp lệ." : "Invalid title.");
        }
        patch.title = cleanTitle;
      }
      if (category !== undefined && category !== null) {
        patch.category = cleanCategory(category, note.category);
      }
      if (tags !== undefined) patch.tags = cleanTags(tags);
      if (aliases !== undefined) patch.aliases = cleanAliases(aliases);
      if (properties !== undefined) patch.properties = cleanProperties(properties);
      if (isPinned !== undefined) {
        const pinned = cleanBoolean(isPinned);
        if (pinned !== undefined) patch.isPinned = pinned;
      }
      if (rest.folderId !== undefined) patch.folderId = rest.folderId;
      if (rest.documentId !== undefined) patch.documentId = rest.documentId;
      if (rest.unitIndex !== undefined) patch.unitIndex = rest.unitIndex;
      if (content !== undefined) patch.content = content;
      if (vault && updateIncomingLinks !== undefined) {
        patch.updateIncomingLinks = updateIncomingLinks;
      }

      try {
        const changes = updateNoteSchema.parse(patch);
        if (
          !append &&
          !replace &&
          Object.keys(changes).length === 0
        ) {
          return fail(
            vi
              ? "Cần chỉ rõ nội dung hoặc trường cần thay đổi."
              : "Specify at least one change."
          );
        }
        return proposal({
          kind: "update_note",
          noteId,
          title: note.title,
          expectedUpdatedAt: expectedUpdatedAt,
          changes,
          append,
          replace,
        });
      } catch (err) {
        return fail(validationMessage(err));
      }
    },
  });

  tools.propose_delete_note = tool({
    description: vi
      ? "Đề xuất xóa một ghi chú (cần người dùng duyệt). Chỉ dùng khi người dùng yêu cầu rõ ràng; đọc ghi chú trước và truyền đúng updatedAt."
      : "Propose deleting a note (requires user approval). Use only when the user explicitly asks; read the note first and pass the latest updatedAt.",
    inputSchema: z.object({
      noteId: id,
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

  if (vault) {
    Object.assign(tools, buildNoteVaultWriteTools({ vi }));
  }

  return tools;
}
