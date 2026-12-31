import { apiFetch } from "@/shared/api/http-client";
import type {
  CustomNoteTemplateItem,
  FolderDeleteImpact,
  NoteAttachmentItem,
  NoteCategory,
  VaultTrashItem,
  VaultTrashItemKind,
} from "@/contracts";
import type { VaultSyncMode } from "@/features/settings";

export interface LocalDirEntryClient {
  name: string;
  path: string;
  hasObsidian: boolean;
  mdCount: number;
}

export interface LocalDirBrowseClientResult {
  currentPath: string;
  parentPath: string | null;
  homePath: string;
  roots: string[];
  directories: LocalDirEntryClient[];
}

export interface VaultSyncConflictClientItem {
  conflictFile: string;
  title: string;
  noteId: string | null;
  dbTitle: string | null;
  dbContent: string;
  diskContent: string;
  addedLines: number;
  removedLines: number;
  modifiedAt: number;
}

export interface NoteRevisionClientItem {
  id: string;
  noteId: string;
  title: string;
  content: string;
  contentHash: string;
  triggerType: string;
  changeSummary: string;
  createdAt: number;
}

export interface AttachmentStorageStats {
  totalCount: number;
  totalBytes: number;
  orphanCount: number;
  orphanBytes: number;
  byKind: Record<string, { count: number; bytes: number }>;
}

export async function uploadNoteAttachmentApi(
  file: File,
  noteId?: string | null
): Promise<NoteAttachmentItem> {
  const form = new FormData();
  form.append("file", file);
  if (noteId) form.append("noteId", noteId);
  const res = await fetch("/api/notes/attachments", {
    method: "POST",
    body: form,
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    attachment?: NoteAttachmentItem;
  };
  if (!res.ok || !data.attachment) {
    throw new Error(data.error || "Failed to upload attachment");
  }
  return data.attachment;
}

export function fetchNoteAttachmentsApi(params?: {
  noteId?: string;
  includeOrphanStatus?: boolean;
}) {
  const sp = new URLSearchParams();
  if (params?.noteId) sp.set("noteId", params.noteId);
  if (params?.includeOrphanStatus) sp.set("includeOrphanStatus", "true");
  return apiFetch<{
    attachments: NoteAttachmentItem[];
    stats: AttachmentStorageStats;
  }>(`/api/notes/attachments?${sp.toString()}`);
}

export function fetchNoteAttachmentApi(id: string, includeText = false) {
  return apiFetch<{ attachment: NoteAttachmentItem }>(
    `/api/notes/attachments/${id}${includeText ? "?includeText=true" : ""}`
  );
}

export function deleteNoteAttachmentApi(id: string, permanent = false) {
  return apiFetch<{ ok: boolean; trashed: boolean }>(
    `/api/notes/attachments/${id}${permanent ? "?permanent=true" : ""}`,
    { method: "DELETE" }
  );
}

export function cleanupOrphanAttachmentsApi() {
  return apiFetch<{ movedCount: number; freedBytes: number }>(
    "/api/notes/attachments",
    { method: "POST", body: { action: "cleanup_orphans" } }
  );
}

export function importAttachmentToLibraryApi(id: string) {
  return apiFetch<{
    attachment: NoteAttachmentItem;
    documentId: string;
    alreadyLinked: boolean;
  }>(`/api/notes/attachments/${id}/import-library`, { method: "POST" });
}

export function runAttachmentAiApi(
  id: string,
  action: "summarize" | "key_points" | "study_table" | "checklist",
  locale: "vi" | "en"
) {
  return apiFetch<{ action: string; markdown: string }>(
    `/api/notes/attachments/${id}/ai`,
    { method: "POST", body: { action, locale } }
  );
}

export function fetchFolderDeleteImpactApi(folderId: string) {
  return apiFetch<{ impact: FolderDeleteImpact }>(
    `/api/notes/folders/${folderId}`
  );
}

export function deleteNoteFolderWithModeApi(
  id: string,
  opts?: { mode?: "keep_children" | "cascade"; permanent?: boolean }
) {
  const sp = new URLSearchParams();
  if (opts?.mode) sp.set("mode", opts.mode);
  if (opts?.permanent) sp.set("permanent", "true");
  return apiFetch<{ ok: boolean; trashed: boolean; batchId?: string }>(
    `/api/notes/folders/${id}?${sp.toString()}`,
    { method: "DELETE" }
  );
}

export function deleteNotePermanentApi(id: string) {
  return apiFetch<{ ok: boolean }>(`/api/notes/${id}?permanent=true`, {
    method: "DELETE",
  });
}

export function deleteCanvasPermanentApi(id: string) {
  return apiFetch<{ ok: boolean }>(`/api/notes/canvases/${id}?permanent=true`, {
    method: "DELETE",
  });
}

export function runVaultBulkActionApi(payload: {
  action: "delete" | "permanent_delete" | "move";
  noteIds?: string[];
  folderIds?: string[];
  canvasIds?: string[];
  targetFolderId?: string | null;
}) {
  return apiFetch<{ ok: boolean; affectedCount: number; batchId?: string }>(
    "/api/notes/bulk",
    { method: "POST", body: payload }
  );
}

export function fetchVaultTrashApi(params?: {
  kind?: VaultTrashItemKind | "all";
  q?: string;
}) {
  const sp = new URLSearchParams();
  if (params?.kind && params.kind !== "all") sp.set("kind", params.kind);
  if (params?.q) sp.set("q", params.q);
  return apiFetch<{
    items: VaultTrashItem[];
    counts: {
      all: number;
      note: number;
      folder: number;
      canvas: number;
      attachment: number;
    };
    retentionDays: number;
  }>(`/api/notes/trash?${sp.toString()}`);
}

export function restoreTrashItemApi(
  kind: VaultTrashItemKind,
  id: string,
  restoreSubtree = true
) {
  return apiFetch<{ ok: boolean; restoredCount: number }>("/api/notes/trash", {
    method: "POST",
    body: { action: "restore", kind, id, restoreSubtree },
  });
}

export function restoreAllTrashApi() {
  return apiFetch<{ ok: boolean; restoredCount: number }>("/api/notes/trash", {
    method: "POST",
    body: { action: "restore_all" },
  });
}

export function permanentDeleteTrashItemApi(kind: VaultTrashItemKind, id: string) {
  return apiFetch<{ ok: boolean }>("/api/notes/trash", {
    method: "POST",
    body: { action: "delete_permanent", kind, id },
  });
}

export function emptyVaultTrashApi() {
  return apiFetch<{ ok: boolean; deletedCount: number }>("/api/notes/trash", {
    method: "POST",
    body: { action: "empty" },
  });
}

export function browseLocalDirectoriesApi(dirPath?: string) {
  const sp = new URLSearchParams();
  if (dirPath) sp.set("path", dirPath);
  return apiFetch<LocalDirBrowseClientResult>(
    `/api/notes/vault/browse?${sp.toString()}`
  );
}

export function createLocalSyncSubfolderApi(parentPath: string, folderName: string) {
  return apiFetch<{ path: string; name: string }>("/api/notes/vault/browse", {
    method: "POST",
    body: { parentPath, folderName },
  });
}

export function fetchVaultSyncConflictsApi(directory?: string) {
  const sp = new URLSearchParams();
  if (directory) sp.set("directory", directory);
  return apiFetch<{
    directory: string;
    conflicts: VaultSyncConflictClientItem[];
  }>(`/api/notes/vault/sync/conflicts?${sp.toString()}`);
}

export function resolveVaultSyncConflictApi(payload: {
  directory?: string;
  conflictFile: string;
  resolution: "keep_db" | "keep_disk" | "keep_both";
}) {
  return apiFetch<{ ok: boolean; createdNoteId?: string }>(
    "/api/notes/vault/sync/conflicts",
    { method: "POST", body: payload }
  );
}

export function syncVaultFolderAdvancedApi(payload: {
  directory: string;
  dryRun?: boolean;
  mode?: VaultSyncMode;
  includeAttachments?: boolean;
  includeCanvases?: boolean;
}) {
  return apiFetch<{
    result: {
      directory: string;
      dryRun: boolean;
      mode?: VaultSyncMode;
      pushedCreated: number;
      pushedUpdated: number;
      pulledCreated: number;
      pulledUpdated: number;
      trashedOnDisk: number;
      deletedInDb: number;
      unchanged: number;
      attachmentsPushed?: number;
      attachmentsPulled?: number;
      canvasesPushed?: number;
      canvasesPulled?: number;
      truncated: boolean;
      trashedFiles: Array<{
        noteId: string;
        title: string;
        originalRelPath: string;
        trashRelPath: string;
      }>;
      conflicts: Array<{
        noteId: string;
        title: string;
        relPath: string;
        conflictFile: string;
      }>;
      lastSyncedAt: number;
    };
  }>("/api/notes/vault/sync", { method: "POST", body: payload });
}

export function fetchCustomNoteTemplatesApi() {
  return apiFetch<{ templates: CustomNoteTemplateItem[] }>("/api/notes/templates");
}

export function createCustomNoteTemplateApi(payload: {
  name: string;
  description?: string;
  category?: NoteCategory;
  content: string;
  tags?: string[];
}) {
  return apiFetch<{ template: CustomNoteTemplateItem }>("/api/notes/templates", {
    method: "POST",
    body: payload,
  });
}

export function deleteCustomNoteTemplateApi(id: string) {
  return apiFetch<{ ok: boolean }>(`/api/notes/templates/${id}`, {
    method: "DELETE",
  });
}

export function fetchNoteRevisionsApi(noteId: string) {
  return apiFetch<{ revisions: NoteRevisionClientItem[] }>(
    `/api/memory/note-revisions?noteId=${encodeURIComponent(noteId)}`
  );
}

export function createNoteSnapshotApi(noteId: string, changeSummary?: string) {
  return apiFetch<{ revision: NoteRevisionClientItem }>(
    "/api/memory/note-revisions",
    {
      method: "POST",
      body: { action: "snapshot", noteId, changeSummary: changeSummary || "" },
    }
  );
}

export function restoreNoteRevisionApi(noteId: string, revisionId: string) {
  return apiFetch<{ ok: boolean; note?: { title: string; content: string } }>(
    "/api/memory/note-revisions",
    {
      method: "POST",
      body: { action: "restore", noteId, revisionId },
    }
  );
}
