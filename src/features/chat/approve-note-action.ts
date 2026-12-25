import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, getSqlite, schema } from "@/db";
import {
  createCanvasSchema, createFolderSchema, createNote, createNoteCanvas,
  createNoteFolder, createNoteSchema, dailyNoteSchema, deleteNote,
  deleteNoteCanvas, deleteNoteFolder, getNoteById, getNoteCanvasById,
  getOrCreateDailyNote, sanitizeNoteProperties, updateCanvasSchema,
  updateFolderSchema, updateNote, updateNoteCanvas, updateNoteFolder,
  updateNoteSchema,
} from "@/features/notes/server";
import { ApiError } from "@/shared/api/route-handler";
import { safeJsonParse } from "@/lib/utils";
import { isNoteAction, type NoteAction, type NoteActionResult } from "./note-actions";
import { MAX_NOTE_CHARS } from "./note-tool-utils";
import type { ChatMessagePart } from "./types";

export const approveNoteActionSchema = z.object({
  messageId: z.string().min(1).max(160),
  cardId: z.string().min(1).max(160),
  locale: z.enum(["vi", "en"]).default("vi"),
  edits: z
    .object({
      title: z.string().trim().min(1).max(200).optional(),
      contentMarkdown: z.string().min(1).max(MAX_NOTE_CHARS).optional(),
      append: z.string().min(1).max(MAX_NOTE_CHARS).optional(),
      replaceAfter: z.string().max(MAX_NOTE_CHARS).optional(),
      content: z.string().min(1).max(MAX_NOTE_CHARS).optional(),
    })
    .optional(),
}).strict();

export const markActionCardSavedSchema = z
  .object({
    messageId: z.string().min(1).max(160),
    cardId: z.string().min(1).max(160),
    action: z.enum(["save", "dismiss"]).optional().default("save"),
  })
  .strict();

export const dismissActionCardSchema = z
  .object({
    messageId: z.string().min(1).max(160),
    cardId: z.string().min(1).max(160),
  })
  .strict();

export const recordSavedNoteSchema = z
  .object({
    messageId: z.string().min(1).max(160),
    noteId: z.string().min(1).max(160),
  })
  .strict();

function appendText(body: string, addition: string) {
  return body ? body + "\n\n" + addition : addition;
}

function changedNoteError(locale: "vi" | "en") {
  return new ApiError(409, locale === "vi"
    ? "Ghi chú đã thay đổi. Hãy yêu cầu AI đọc lại và đề xuất bản sửa mới."
    : "This note has changed. Ask the AI to read it again and draft a new edit.");
}

function changedCanvasError(locale: "vi" | "en") {
  return new ApiError(409, locale === "vi"
    ? "Canvas đã thay đổi. Hãy yêu cầu AI đọc lại và đề xuất bản sửa mới."
    : "This canvas has changed. Ask the AI to read it again and draft a new edit.");
}

function applyNoteAction(
  action: NoteAction, documentId: string | null, locale: "vi" | "en"
): NoteActionResult {
  if (action.kind === "create_note") {
    const note = createNote(createNoteSchema.parse({
      ...action, category: action.category ?? "key_idea",
      documentId: documentId ?? action.documentId ?? null,
      properties: sanitizeNoteProperties(action.properties),
      sourceType: "ai_chat", content: action.contentMarkdown,
    }));
    return { type: "note", id: note.id };
  }
  if (action.kind === "update_note") {
    const note = getNoteById(action.noteId);
    if (documentId && note.documentId !== documentId) throw new ApiError(404, "Note not found");
    const changes = updateNoteSchema.parse({
      ...action.changes,
      ...(action.changes.properties !== undefined
        ? { properties: sanitizeNoteProperties(action.changes.properties) }
        : {}),
    });
    if (note.updatedAt !== action.expectedUpdatedAt ||
        (action.replace && note.content.split(action.replace.before).length !== 2)) {
      throw changedNoteError(locale);
    }
    if (documentId) {
      delete changes.documentId;
      delete changes.folderId;
    }
    // A title edit must not silently modify other notes.
    changes.updateIncomingLinks = !documentId && changes.updateIncomingLinks === true;
    if (action.append) changes.content = appendText(note.content, action.append);
    if (action.replace) {
      const { before, after } = action.replace;
      changes.content = note.content.replace(before, () => after);
    }
    if (changes.unitIndex !== undefined) changes.unitLabel = "";
    updateNote(note.id, updateNoteSchema.parse(changes));
    return { type: "note", id: note.id };
  }
  if (action.kind === "delete_note") {
    const note = getNoteById(action.noteId);
    if (documentId && note.documentId !== documentId) throw new ApiError(404, "Note not found");
    if (note.updatedAt !== action.expectedUpdatedAt) throw changedNoteError(locale);
    deleteNote(note.id);
    return { type: "note", id: note.id, deleted: true };
  }
  if (documentId) throw new ApiError(403, "Vault action outside document scope");
  if (action.kind === "daily_note") {
    const { note } = getOrCreateDailyNote(dailyNoteSchema.parse({ date: action.title, locale }));
    const nextContent = appendText(note.content, action.contentMarkdown);
    if (nextContent.length > MAX_NOTE_CHARS) {
      throw new ApiError(
        400,
        locale === "vi"
          ? `Nhật ký sau khi nối sẽ vượt quá ${MAX_NOTE_CHARS} ký tự.`
          : `Appending to the daily journal would exceed ${MAX_NOTE_CHARS} characters.`
      );
    }
    updateNote(note.id, updateNoteSchema.parse({ content: nextContent }));
    return { type: "note", id: note.id };
  }
  if (action.kind === "create_folder") {
    const folder = createNoteFolder(createFolderSchema.parse({ name: action.title, parentId: action.parentId }));
    return { type: "folder", id: folder.id };
  }
  if (action.kind === "update_folder") {
    const changes = updateFolderSchema.parse(action.changes);
    if (Object.keys(changes).length === 0) throw new ApiError(400, "No folder changes");
    const folder = updateNoteFolder(action.folderId, changes);
    return { type: "folder", id: folder.id };
  }
  if (action.kind === "delete_folder") {
    deleteNoteFolder(action.folderId);
    return { type: "folder", id: action.folderId, deleted: true };
  }
  if (action.kind === "update_canvas") {
    const canvas = getNoteCanvasById(action.canvasId);
    if (canvas.updatedAt !== action.expectedUpdatedAt) {
      throw changedCanvasError(locale);
    }
    const changes = updateCanvasSchema.parse(action.changes);
    if (Object.keys(changes).length === 0) throw new ApiError(400, "No canvas changes");
    const updated = updateNoteCanvas(canvas.id, changes);
    return { type: "canvas", id: updated.id };
  }
  if (action.kind === "delete_canvas") {
    const canvas = getNoteCanvasById(action.canvasId);
    if (canvas.updatedAt !== action.expectedUpdatedAt) {
      throw changedCanvasError(locale);
    }
    deleteNoteCanvas(canvas.id);
    return { type: "canvas", id: canvas.id, deleted: true };
  }
  const canvas = createNoteCanvas(createCanvasSchema.parse(action));
  return { type: "canvas", id: canvas.id };
}

function mergeApprovedEdits(
  action: NoteAction,
  edits: z.infer<typeof approveNoteActionSchema>["edits"]
): NoteAction {
  if (!edits) return action;
  if (action.kind === "create_note") {
    return {
      ...action,
      ...(edits.title ? { title: edits.title } : {}),
      ...(edits.contentMarkdown ? { contentMarkdown: edits.contentMarkdown } : {}),
    };
  }
  if (action.kind === "daily_note") {
    return {
      ...action,
      ...(edits.contentMarkdown ? { contentMarkdown: edits.contentMarkdown } : {}),
    };
  }
  if (action.kind === "update_note") {
    return {
      ...action,
      ...(edits.append !== undefined && action.append !== undefined
        ? { append: edits.append }
        : {}),
      ...(edits.replaceAfter !== undefined && action.replace
        ? { replace: { ...action.replace, after: edits.replaceAfter } }
        : {}),
      changes: {
        ...action.changes,
        ...(edits.title ? { title: edits.title } : {}),
        ...(edits.content !== undefined && action.changes.content !== undefined
          ? { content: edits.content }
          : {}),
      },
    };
  }
  return action;
}

// Use only the proposal stored with the assistant message. The write and its
// receipt commit together, so even a retry after a lost HTTP response is safe.
export function approveNoteAction({
  messageId,
  cardId,
  locale = "vi",
  edits,
}: z.input<typeof approveNoteActionSchema>) {
  const db = getDb();
  const { chatSessions, chatMessages, courseChatMessages } = schema;
  return getSqlite().transaction(() => {
    const chatRow = db.select({
      parts: chatMessages.partsJson, role: chatMessages.role, documentId: chatSessions.documentId,
    }).from(chatMessages).innerJoin(chatSessions, eq(chatMessages.sessionId, chatSessions.id))
      .where(eq(chatMessages.id, messageId)).get();
    const courseRow = !chatRow
      ? db.select({
          parts: courseChatMessages.partsJson, role: courseChatMessages.role,
        }).from(courseChatMessages).where(eq(courseChatMessages.id, messageId)).get()
      : undefined;
    const row = chatRow
      ? { parts: chatRow.parts, role: chatRow.role, documentId: chatRow.documentId, isCourse: false }
      : courseRow
        ? { parts: courseRow.parts, role: courseRow.role, documentId: null, isCourse: true }
        : null;
    if (!row || row.role !== "assistant") throw new ApiError(404, "Chat message not found");
    const parts = safeJsonParse<ChatMessagePart[]>(row.parts, []);
    const card = parts.find((part) => part.type === "action-card" && part.id === cardId);
    if (card?.type !== "action-card" || !isNoteAction(card.data) || card.status === "dismissed") {
      throw new ApiError(404, "Note proposal not found");
    }
    if (card.status === "saved") {
      if (!card.savedTarget) throw new ApiError(409, "Already saved");
      return card.savedTarget;
    }
    const effectiveAction = mergeApprovedEdits(card.data, edits);
    const target = applyNoteAction(effectiveAction, row.documentId, locale);
    card.data = effectiveAction;
    card.savedTarget = target;
    card.status = "saved";
    if (row.isCourse) {
      db.update(courseChatMessages).set({ partsJson: JSON.stringify(parts) })
        .where(eq(courseChatMessages.id, messageId)).run();
    } else {
      db.update(chatMessages).set({ partsJson: JSON.stringify(parts) })
        .where(eq(chatMessages.id, messageId)).run();
    }
    return target;
  }).immediate();
}

/**
 * Marks any pending action card (note or studio proposal) as dismissed so
 * reloads do not prompt the user for a rejected proposal again.
 */
export function dismissActionCard({
  messageId,
  cardId,
}: z.infer<typeof dismissActionCardSchema>) {
  const db = getDb();
  const { chatMessages, courseChatMessages } = schema;
  return getSqlite().transaction(() => {
    const chatRow = db
      .select({ parts: chatMessages.partsJson, role: chatMessages.role })
      .from(chatMessages)
      .where(eq(chatMessages.id, messageId))
      .get();
    const courseRow = !chatRow
      ? db
          .select({ parts: courseChatMessages.partsJson, role: courseChatMessages.role })
          .from(courseChatMessages)
          .where(eq(courseChatMessages.id, messageId))
          .get()
      : undefined;
    const row = chatRow
      ? { ...chatRow, isCourse: false }
      : courseRow
        ? { ...courseRow, isCourse: true }
        : null;
    if (!row || row.role !== "assistant") {
      throw new ApiError(404, "Chat message not found");
    }
    const parts = safeJsonParse<ChatMessagePart[]>(row.parts, []);
    const card = parts.find(
      (part) => part.type === "action-card" && part.id === cardId
    );
    if (card?.type !== "action-card") {
      throw new ApiError(404, "Action card not found");
    }
    if (card.status === "saved") {
      throw new ApiError(409, "Action card was already saved");
    }
    if (card.status === "dismissed") return { status: "dismissed" as const };
    card.status = "dismissed";
    if (row.isCourse) {
      db.update(courseChatMessages)
        .set({ partsJson: JSON.stringify(parts) })
        .where(eq(courseChatMessages.id, messageId))
        .run();
    } else {
      db.update(chatMessages)
        .set({ partsJson: JSON.stringify(parts) })
        .where(eq(chatMessages.id, messageId))
        .run();
    }
    return { status: "dismissed" as const };
  }).immediate();
}

/**
 * Persist an approval receipt for action cards handled by the client
 * (flashcards, bookmarks, highlights). Note actions keep their stronger
 * transactional path in approveNoteAction.
 */
export function markActionCardSaved({
  messageId,
  cardId,
  action = "save",
}: z.input<typeof markActionCardSavedSchema>) {
  if (action === "dismiss") {
    return dismissActionCard({ messageId, cardId });
  }
  const db = getDb();
  const { chatMessages, courseChatMessages } = schema;
  return getSqlite().transaction(() => {
    const chatRow = db
      .select({ parts: chatMessages.partsJson, role: chatMessages.role })
      .from(chatMessages)
      .where(eq(chatMessages.id, messageId))
      .get();
    const courseRow = !chatRow
      ? db
          .select({ parts: courseChatMessages.partsJson, role: courseChatMessages.role })
          .from(courseChatMessages)
          .where(eq(courseChatMessages.id, messageId))
          .get()
      : undefined;
    const row = chatRow
      ? { ...chatRow, isCourse: false }
      : courseRow
        ? { ...courseRow, isCourse: true }
        : null;
    if (!row || row.role !== "assistant") {
      throw new ApiError(404, "Chat message not found");
    }
    const parts = safeJsonParse<ChatMessagePart[]>(row.parts, []);
    const card = parts.find(
      (part) => part.type === "action-card" && part.id === cardId
    );
    if (
      card?.type !== "action-card" ||
      isNoteAction(card.data) ||
      card.status === "dismissed"
    ) {
      throw new ApiError(404, "Action card not found");
    }
    if (card.status === "saved") return { status: "saved" as const };
    card.status = "saved";
    if (row.isCourse) {
      db.update(courseChatMessages)
        .set({ partsJson: JSON.stringify(parts) })
        .where(eq(courseChatMessages.id, messageId))
        .run();
    } else {
      db.update(chatMessages)
        .set({ partsJson: JSON.stringify(parts) })
        .where(eq(chatMessages.id, messageId))
        .run();
    }
    return { status: "saved" as const };
  }).immediate();
}

/** Persist the note created from a plain chat reply so reloads keep the link. */
export function recordSavedNote({
  messageId,
  noteId,
}: z.infer<typeof recordSavedNoteSchema>) {
  const db = getDb();
  const { chatMessages, courseChatMessages, notes } = schema;
  const note = db
    .select({ id: notes.id })
    .from(notes)
    .where(eq(notes.id, noteId))
    .get();
  if (!note) throw new ApiError(404, "Note not found");
  return getSqlite().transaction(() => {
    const chatRow = db
      .select({
        metaJson: chatMessages.metaJson,
        role: chatMessages.role,
      })
      .from(chatMessages)
      .where(eq(chatMessages.id, messageId))
      .get();
    const courseRow = !chatRow
      ? db
          .select({
            metaJson: courseChatMessages.metaJson,
            role: courseChatMessages.role,
          })
          .from(courseChatMessages)
          .where(eq(courseChatMessages.id, messageId))
          .get()
      : undefined;
    const row = chatRow
      ? { ...chatRow, isCourse: false }
      : courseRow
        ? { ...courseRow, isCourse: true }
        : null;
    if (!row || row.role !== "assistant") {
      throw new ApiError(404, "Chat message not found");
    }
    const meta = safeJsonParse<Record<string, unknown>>(row.metaJson, {});
    if (meta.savedNoteId === noteId) return { noteId };
    meta.savedNoteId = noteId;
    if (row.isCourse) {
      db.update(courseChatMessages)
        .set({ metaJson: JSON.stringify(meta) })
        .where(eq(courseChatMessages.id, messageId))
        .run();
    } else {
      db.update(chatMessages)
        .set({ metaJson: JSON.stringify(meta) })
        .where(eq(chatMessages.id, messageId))
        .run();
    }
    return { noteId };
  }).immediate();
}
