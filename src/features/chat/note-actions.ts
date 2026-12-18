import type { NoteCategory, JsonCanvasData } from "@/contracts";

interface NoteFields {
  category?: NoteCategory;
  tags?: string[];
  aliases?: string[];
  properties?: Record<string, string>;
  isPinned?: boolean;
  folderId?: string | null;
  documentId?: string | null;
  unitIndex?: number | null;
}

export type NoteAction =
  | (NoteFields & {
      kind: "create_note";
      title: string;
      contentMarkdown: string;
      unitIndex: number | null;
      fromReply?: boolean;
    })
  | {
      kind: "update_note";
      noteId: string;
      title: string;
      expectedUpdatedAt: number;
      changes: NoteFields & { title?: string; content?: string; updateIncomingLinks?: boolean };
      append?: string;
      replace?: { before: string; after: string };
    }
  | {
      kind: "delete_note";
      noteId: string;
      title: string;
      expectedUpdatedAt: number;
    }
  | { kind: "daily_note"; title: string; contentMarkdown: string }
  | { kind: "create_folder"; title: string; parentId?: string | null }
  | {
      kind: "update_folder";
      folderId: string;
      title: string;
      changes: { name?: string; parentId?: string | null; icon?: string; sortOrder?: number };
    }
  | { kind: "delete_folder"; folderId: string; title: string }
  | { kind: "create_canvas"; title: string; folderId?: string | null; data: JsonCanvasData }
  | {
      kind: "update_canvas";
      canvasId: string;
      title: string;
      expectedUpdatedAt: number;
      changes: { title?: string; folderId?: string | null; data?: JsonCanvasData };
    }
  | {
      kind: "delete_canvas";
      canvasId: string;
      title: string;
      expectedUpdatedAt: number;
    };

export type NoteActionResult = {
  id: string;
  type: "note" | "folder" | "canvas";
  deleted?: boolean;
};

export function isNoteAction(data: { kind: string }): data is NoteAction {
  return [
    "create_note",
    "update_note",
    "delete_note",
    "daily_note",
    "create_folder",
    "update_folder",
    "delete_folder",
    "create_canvas",
    "update_canvas",
    "delete_canvas",
  ].includes(data.kind);
}
