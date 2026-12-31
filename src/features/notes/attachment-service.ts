import crypto from "crypto";
import fs from "fs";
import path from "path";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, getNoteAttachmentsDir, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { createId, safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import type {
  NoteAttachmentItem,
  NoteAttachmentKind,
  NoteAttachmentMetadata,
} from "@/contracts";
import {
  detectAttachmentKind,
  extractAttachmentPreview,
} from "./attachment-parser";

export const MAX_NOTE_ATTACHMENT_BYTES = 50 * 1024 * 1024; // 50 MB

const SAFE_STORED_NAME_RE = /^[A-Za-z0-9_-]{4,120}\.[A-Za-z0-9]{1,16}$/;

function sanitizeDisplayFileName(raw: string): string {
  const base = path.basename(raw || "attachment").replace(/[\r\n\0\[\]|]/g, " ").trim();
  return (base || "attachment").slice(0, 180);
}

export function buildAttachmentEmbedMarkdown(id: string, fileName: string): string {
  const safeName = fileName.replace(/[\[\]|\r\n]/g, " ").trim() || "document";
  return `![[attachment:${id}|${safeName}]]`;
}

export function serializeAttachmentRow(
  row: typeof schema.noteAttachments.$inferSelect,
  opts?: {
    includeExtractedText?: boolean;
    referencedByNoteCount?: number;
  }
): NoteAttachmentItem {
  const metadata = safeJsonParse<NoteAttachmentMetadata>(row.metadataJson, {});
  const url = `/api/notes/attachments/${row.id}/file`;
  return {
    id: row.id,
    noteId: row.noteId ?? null,
    fileName: row.fileName,
    storedName: row.storedName,
    mimeType: row.mimeType,
    fileKind: row.fileKind as NoteAttachmentKind,
    fileSize: row.fileSize,
    sha256: row.sha256,
    metadata,
    ...(opts?.includeExtractedText ? { extractedText: row.extractedText } : {}),
    linkedDocumentId: row.linkedDocumentId ?? null,
    url,
    markdown: buildAttachmentEmbedMarkdown(row.id, row.fileName),
    ...(opts?.referencedByNoteCount !== undefined
      ? {
          referencedByNoteCount: opts.referencedByNoteCount,
          isOrphan: opts.referencedByNoteCount === 0,
        }
      : {}),
    deletedAt: row.deletedAt ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function uploadNoteAttachment(params: {
  buffer: Buffer;
  fileName: string;
  mimeType?: string;
  noteId?: string | null;
}): Promise<NoteAttachmentItem> {
  const { buffer, noteId = null } = params;
  if (!buffer || buffer.length === 0) {
    throw new ApiError(400, "Uploaded file is empty");
  }
  if (buffer.length > MAX_NOTE_ATTACHMENT_BYTES) {
    throw new ApiError(413, "Attachment exceeds 50 MB limit");
  }

  const db = getDb();
  if (noteId) {
    const note = db
      .select({ id: schema.notes.id })
      .from(schema.notes)
      .where(and(eq(schema.notes.id, noteId), isNull(schema.notes.deletedAt)))
      .get();
    if (!note) {
      throw new ApiError(404, "Target note not found");
    }
  }

  const displayName = sanitizeDisplayFileName(params.fileName);
  const detected = detectAttachmentKind(displayName, params.mimeType);
  const safeExt = detected.ext.replace(/[^.a-z0-9]/gi, "").slice(0, 16) || ".bin";
  const id = createId("att");
  const storedName = `${id}${safeExt.startsWith(".") ? safeExt : `.${safeExt}`}`;
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");

  const dir = getNoteAttachmentsDir();
  const fullPath = path.join(dir, storedName);
  fs.writeFileSync(fullPath, buffer);

  const { metadata, extractedText } = await extractAttachmentPreview(
    buffer,
    displayName,
    detected.fileKind,
    detected.language
  );

  const now = Date.now();
  const record: typeof schema.noteAttachments.$inferInsert = {
    id,
    noteId,
    fileName: displayName,
    storedName,
    mimeType: detected.mimeType,
    fileKind: detected.fileKind,
    fileSize: buffer.length,
    sha256,
    metadataJson: JSON.stringify(metadata),
    extractedText,
    linkedDocumentId: null,
    deletedAt: null,
    deletedBatchId: null,
    createdAt: now,
    updatedAt: now,
  };

  db.insert(schema.noteAttachments).values(record).run();
  const created = db
    .select()
    .from(schema.noteAttachments)
    .where(eq(schema.noteAttachments.id, id))
    .get();
  return serializeAttachmentRow(created!);
}

function countAttachmentReferencesInActiveNotes(): Map<string, number> {
  const db = getDb();
  const activeNotes = db
    .select({ id: schema.notes.id, content: schema.notes.content })
    .from(schema.notes)
    .where(isNull(schema.notes.deletedAt))
    .all();

  const counts = new Map<string, number>();
  const refRe = /attachment:([A-Za-z0-9_-]+)/g;
  for (const n of activeNotes) {
    const seenInNote = new Set<string>();
    let m: RegExpExecArray | null;
    while ((m = refRe.exec(n.content)) !== null) {
      seenInNote.add(m[1]);
    }
    for (const attId of seenInNote) {
      counts.set(attId, (counts.get(attId) || 0) + 1);
    }
  }
  return counts;
}

export function listNoteAttachments(filter?: {
  noteId?: string;
  includeOrphanStatus?: boolean;
}): {
  attachments: NoteAttachmentItem[];
  stats: {
    totalCount: number;
    totalBytes: number;
    orphanCount: number;
    orphanBytes: number;
    byKind: Record<string, { count: number; bytes: number }>;
  };
} {
  const db = getDb();
  const rows = filter?.noteId
    ? db
        .select()
        .from(schema.noteAttachments)
        .where(
          and(
            eq(schema.noteAttachments.noteId, filter.noteId),
            isNull(schema.noteAttachments.deletedAt)
          )
        )
        .orderBy(desc(schema.noteAttachments.createdAt))
        .all()
    : db
        .select()
        .from(schema.noteAttachments)
        .where(isNull(schema.noteAttachments.deletedAt))
        .orderBy(desc(schema.noteAttachments.createdAt))
        .all();

  const refCounts = filter?.includeOrphanStatus
    ? countAttachmentReferencesInActiveNotes()
    : null;

  let totalBytes = 0;
  let orphanCount = 0;
  let orphanBytes = 0;
  const byKind: Record<string, { count: number; bytes: number }> = {};

  const attachments = rows.map((row) => {
    totalBytes += row.fileSize;
    const bucket = byKind[row.fileKind] || { count: 0, bytes: 0 };
    bucket.count += 1;
    bucket.bytes += row.fileSize;
    byKind[row.fileKind] = bucket;

    const refCount = refCounts ? refCounts.get(row.id) || 0 : undefined;
    if (refCount === 0) {
      orphanCount += 1;
      orphanBytes += row.fileSize;
    }
    return serializeAttachmentRow(row, { referencedByNoteCount: refCount });
  });

  return {
    attachments,
    stats: {
      totalCount: attachments.length,
      totalBytes,
      orphanCount,
      orphanBytes,
      byKind,
    },
  };
}

export function getNoteAttachmentById(
  id: string,
  opts?: { includeTrashed?: boolean; includeExtractedText?: boolean }
): NoteAttachmentItem {
  const db = getDb();
  const row = db
    .select()
    .from(schema.noteAttachments)
    .where(eq(schema.noteAttachments.id, id))
    .get();
  if (!row || (!opts?.includeTrashed && row.deletedAt !== null)) {
    throw new ApiError(404, "Attachment not found");
  }
  return serializeAttachmentRow(row, {
    includeExtractedText: opts?.includeExtractedText,
  });
}

export function resolveNoteAttachmentFile(id: string): {
  filePath: string;
  fileName: string;
  mimeType: string;
  fileKind: NoteAttachmentKind;
  fileSize: number;
} | null {
  const db = getDb();
  const row = db
    .select()
    .from(schema.noteAttachments)
    .where(and(eq(schema.noteAttachments.id, id), isNull(schema.noteAttachments.deletedAt)))
    .get();
  if (!row) return null;
  if (!SAFE_STORED_NAME_RE.test(row.storedName)) return null;

  const root = path.resolve(getNoteAttachmentsDir());
  const candidate = path.resolve(root, row.storedName);
  if (!candidate.startsWith(root + path.sep)) return null;
  if (!fs.existsSync(candidate)) return null;

  const stat = fs.statSync(candidate);
  if (!stat.isFile()) return null;

  const realRoot = fs.realpathSync(root);
  const realCandidate = fs.realpathSync(candidate);
  if (!realCandidate.startsWith(realRoot + path.sep)) return null;

  return {
    filePath: realCandidate,
    fileName: row.fileName,
    mimeType: row.mimeType,
    fileKind: row.fileKind as NoteAttachmentKind,
    fileSize: stat.size,
  };
}

export function softDeleteNoteAttachment(id: string, batchId: string | null = null): void {
  const db = getDb();
  const existing = db
    .select({ id: schema.noteAttachments.id })
    .from(schema.noteAttachments)
    .where(eq(schema.noteAttachments.id, id))
    .get();
  if (!existing) throw new ApiError(404, "Attachment not found");

  const now = Date.now();
  db.update(schema.noteAttachments)
    .set({ deletedAt: now, deletedBatchId: batchId, updatedAt: now })
    .where(eq(schema.noteAttachments.id, id))
    .run();
}

export function permanentlyDeleteNoteAttachment(id: string): void {
  const db = getDb();
  const row = db
    .select({ id: schema.noteAttachments.id, storedName: schema.noteAttachments.storedName })
    .from(schema.noteAttachments)
    .where(eq(schema.noteAttachments.id, id))
    .get();
  if (!row) return;

  db.delete(schema.noteAttachments).where(eq(schema.noteAttachments.id, id)).run();

  if (SAFE_STORED_NAME_RE.test(row.storedName)) {
    const root = path.resolve(getNoteAttachmentsDir());
    const candidate = path.resolve(root, row.storedName);
    if (candidate.startsWith(root + path.sep) && fs.existsSync(candidate)) {
      try {
        fs.unlinkSync(candidate);
      } catch {
        // ignore fs cleanup race
      }
    }
  }
}

export function cleanupOrphanAttachmentsToTrash(): { movedCount: number; freedBytes: number } {
  const { attachments } = listNoteAttachments({ includeOrphanStatus: true });
  const orphans = attachments.filter((a) => a.isOrphan);
  if (orphans.length === 0) return { movedCount: 0, freedBytes: 0 };

  const batchId = createId("trash");
  let freedBytes = 0;
  for (const att of orphans) {
    softDeleteNoteAttachment(att.id, batchId);
    freedBytes += att.fileSize;
  }
  return { movedCount: orphans.length, freedBytes };
}

export async function promoteAttachmentToLibrary(id: string): Promise<{
  attachment: NoteAttachmentItem;
  documentId: string;
  alreadyLinked: boolean;
}> {
  const db = getDb();
  const row = db
    .select()
    .from(schema.noteAttachments)
    .where(and(eq(schema.noteAttachments.id, id), isNull(schema.noteAttachments.deletedAt)))
    .get();
  if (!row) {
    throw new ApiError(404, "Attachment not found");
  }

  if (row.linkedDocumentId) {
    const existingDoc = db
      .select({ id: schema.documents.id })
      .from(schema.documents)
      .where(eq(schema.documents.id, row.linkedDocumentId))
      .get();
    if (existingDoc) {
      return {
        attachment: serializeAttachmentRow(row),
        documentId: existingDoc.id,
        alreadyLinked: true,
      };
    }
  }

  const resolved = resolveNoteAttachmentFile(id);
  if (!resolved) {
    throw new ApiError(404, "Attachment file is missing on disk");
  }

  const buffer = fs.readFileSync(resolved.filePath);
  const ingested = await ingestDocument({
    buffer,
    fileName: row.fileName,
    folder: "Notes",
    tags: ["from-note"],
  });

  const now = Date.now();
  db.update(schema.noteAttachments)
    .set({ linkedDocumentId: ingested.id, updatedAt: now })
    .where(eq(schema.noteAttachments.id, id))
    .run();

  const updated = db
    .select()
    .from(schema.noteAttachments)
    .where(eq(schema.noteAttachments.id, id))
    .get();

  return {
    attachment: serializeAttachmentRow(updated!),
    documentId: ingested.id,
    alreadyLinked: false,
  };
}
