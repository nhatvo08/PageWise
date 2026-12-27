import { type ToolSet } from "ai";
import { z } from "zod";
import { getNoteById } from "@/features/notes/server";
import type { NoteAction } from "./note-actions";
import { buildNoteReadTools } from "./note-read-tools";
import { buildNoteVaultReadTools } from "./note-vault-read-tools";
import { buildNoteVaultWriteTools } from "./note-vault-write-tools";
import {
  buildCreateNoteTool,
  buildDeleteNoteTool,
  buildUpdateNoteTool,
  type NoteWriteHelpersContext,
} from "./note-toolsHelpers";
import {
  booleanInput,
  categoryInput,
  errorResult,
  listInput,
  propertiesInput,
  proposalResult,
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

  const writeCtx: NoteWriteHelpersContext = {
    vi,
    vault,
    documentId,
    readScoped,
    proposal,
    fail,
    unavailable,
    fields,
    location,
  };

  tools.propose_create_note = buildCreateNoteTool(writeCtx);

  if (!read) return tools;

  tools.propose_update_note = buildUpdateNoteTool(writeCtx);
  tools.propose_delete_note = buildDeleteNoteTool(writeCtx);

  if (vault) {
    Object.assign(tools, buildNoteVaultWriteTools({ vi }));
  }

  return tools;
}
