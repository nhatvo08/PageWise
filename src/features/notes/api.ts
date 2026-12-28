import { apiFetch } from "@/shared/api/http-client";
import type {
  BacklinkMention,
  HighlightItem,
  NoteCanvasItem,
  NoteFolderItem,
  NoteItem,
  OutgoingLinkSummary,
  UnlinkedMention,
  VaultGraphData,
} from "@/contracts";
import type {
  CanvasAiInput,
  CreateCanvasInput,
  CreateFolderInput,
  CreateNoteInput,
  CrossDocAiInput,
  DailyNoteInput,
  NoteAiInput,
  UpdateCanvasInput,
  UpdateFolderInput,
  UpdateNoteInput,
} from "./schemas";

export async function fetchNotesApi(params: {
  documentId?: string;
  folderId?: string;
  standaloneOnly?: boolean;
  q?: string;
  includeHighlights?: boolean;
  includeVaultMeta?: boolean;
  signal?: AbortSignal;
}) {
  const sp = new URLSearchParams();
  if (params.documentId) sp.set("documentId", params.documentId);
  if (params.folderId) sp.set("folderId", params.folderId);
  if (params.standaloneOnly) sp.set("standaloneOnly", "true");
  if (params.q) sp.set("q", params.q);
  if (params.includeHighlights) sp.set("includeHighlights", "true");
  if (params.includeVaultMeta) sp.set("includeVaultMeta", "true");
  return apiFetch<{
    notes: NoteItem[];
    highlights?: HighlightItem[];
    documents?: Array<{ id: string; title: string }>;
    folders?: NoteFolderItem[];
    canvases?: NoteCanvasItem[];
  }>(`/api/notes?${sp.toString()}`, { signal: params.signal });
}

export async function createNoteApi(payload: Partial<CreateNoteInput>, leaving = false) {
  return apiFetch<{ note: NoteItem }>("/api/notes", {
    method: "POST",
    keepalive: leaving && new Blob([JSON.stringify(payload)]).size < 60 * 1024,
    body: payload,
  });
}

export async function compileHighlightsNoteApi(payload: {
  documentId: string;
  groupBy?: "unit" | "semantic_role";
  colors?: string[];
  unitIndex?: number | null;
  locale?: "vi" | "en";
}) {
  return apiFetch<{ note: NoteItem | null; markdown: string; highlightCount: number }>("/api/notes", {
    method: "POST",
    body: { action: "compile_highlights", ...payload },
  });
}

export async function updateNoteApi(id: string, payload: UpdateNoteInput, leaving = false) {
  return apiFetch<{ note: NoteItem; updatedLinkedNotes?: NoteItem[] }>(
    `/api/notes/${id}`,
    {
      method: "PATCH",
      keepalive: leaving && new Blob([JSON.stringify(payload)]).size < 60 * 1024,
      body: payload,
    }
  );
}

export async function deleteNoteApi(id: string) {
  return apiFetch<{ ok: boolean }>(`/api/notes/${id}`, {
    method: "DELETE",
  });
}

export async function fetchNoteBacklinksApi(id: string) {
  return apiFetch<{
    linkedMentions: BacklinkMention[];
    unlinkedMentions: UnlinkedMention[];
    outgoingLinks: OutgoingLinkSummary[];
  }>(`/api/notes/${id}/backlinks`);
}

export async function fetchNoteFoldersApi() {
  return apiFetch<{ folders: NoteFolderItem[] }>("/api/notes/folders");
}

export async function createNoteFolderApi(payload: Partial<CreateFolderInput> & { name: string }) {
  return apiFetch<{ folder: NoteFolderItem }>("/api/notes/folders", {
    method: "POST",
    body: payload,
  });
}

export async function updateNoteFolderApi(id: string, payload: UpdateFolderInput) {
  return apiFetch<{ folder: NoteFolderItem }>(`/api/notes/folders/${id}`, {
    method: "PATCH",
    body: payload,
  });
}

export async function deleteNoteFolderApi(id: string) {
  return apiFetch<{ ok: boolean }>(`/api/notes/folders/${id}`, {
    method: "DELETE",
  });
}

export async function openDailyNoteApi(payload: Partial<DailyNoteInput> = {}) {
  return apiFetch<{
    note: NoteItem;
    folder: NoteFolderItem | null;
    created: boolean;
  }>("/api/notes/daily", {
    method: "POST",
    body: payload,
  });
}

export async function fetchVaultGraphApi(params: {
  centerNoteId?: string;
  depth?: number;
  includeTags?: boolean;
  includeDocuments?: boolean;
  includeGhosts?: boolean;
  includeOrphans?: boolean;
} = {}) {
  const sp = new URLSearchParams();
  if (params.centerNoteId) sp.set("centerNoteId", params.centerNoteId);
  if (params.depth) sp.set("depth", String(params.depth));
  if (params.includeTags === false) sp.set("includeTags", "false");
  if (params.includeDocuments === false) sp.set("includeDocuments", "false");
  if (params.includeGhosts === false) sp.set("includeGhosts", "false");
  if (params.includeOrphans === false) sp.set("includeOrphans", "false");
  return apiFetch<VaultGraphData>(`/api/notes/graph?${sp.toString()}`);
}

export async function fetchCanvasesApi() {
  return apiFetch<{ canvases: NoteCanvasItem[] }>("/api/notes/canvases");
}

export async function createCanvasApi(payload: Partial<CreateCanvasInput> & { title: string }) {
  return apiFetch<{ canvas: NoteCanvasItem }>("/api/notes/canvases", {
    method: "POST",
    body: payload,
  });
}

export async function updateCanvasApi(id: string, payload: UpdateCanvasInput, leaving = false) {
  return apiFetch<{ canvas: NoteCanvasItem }>(`/api/notes/canvases/${id}`, {
    method: "PATCH",
      keepalive: leaving && new Blob([JSON.stringify(payload)]).size < 60 * 1024,
    body: payload,
  });
}

export async function deleteCanvasApi(id: string) {
  return apiFetch<{ ok: boolean }>(`/api/notes/canvases/${id}`, {
    method: "DELETE",
  });
}

export async function importVaultZipApi(
  file: File,
  conflictMode: "skip" | "overwrite" | "duplicate" = "skip"
) {
  const form = new FormData();
  form.append("file", file);
  form.append("conflictMode", conflictMode);
  const res = await fetch("/api/notes/vault/import", {
    method: "POST",
    body: form,
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    summary?: {
      foldersCreated: number;
      notesImported: number;
      notesUpdated: number;
      notesSkipped: number;
      canvasesImported: number;
      warnings: string[];
    };
  };
  if (!res.ok) {
    throw new Error(data.error || "Import failed");
  }
  return data.summary!;
}

export async function runNoteAiApi(payload: Partial<NoteAiInput> & {
  action: NoteAiInput["action"];
  documentId?: string | null;
}) {
  return apiFetch<{
    action: NoteAiInput["action"];
    title?: string;
    markdown?: string;
    mermaidCode?: string;
    count?: number;
    score?: number;
    verdict?: string;
    flashcards?: unknown[];
  }>("/api/notes/ai", {
    method: "POST",
    body: payload,
  });
}

export async function runCrossDocAiApi(
  payload: Partial<CrossDocAiInput> & {
    action: CrossDocAiInput["action"];
  }
) {
  return apiFetch<{
    action: CrossDocAiInput["action"];
    markdown?: string;
    sourceCount?: number;
    documentCount?: number;
    flashcards?: Array<{
      id: string;
      front: string;
      back: string;
      documentId: string;
      unitIndex: number;
      unitLabel: string;
    }>;
  }>("/api/notes/cross-doc", {
    method: "POST",
    body: payload,
  });
}

export async function runCanvasAiApi(
  payload: Partial<CanvasAiInput> & {
    action: CanvasAiInput["action"];
    cards: CanvasAiInput["cards"];
  },
  signal?: AbortSignal
) {
  return apiFetch<{
    action: CanvasAiInput["action"];
    title?: string;
    markdown?: string;
    edgeLabel?: string;
    branches?: Array<{
      title: string;
      markdown: string;
      edgeLabel?: string;
      color?: string;
    }>;
    diagramType?: string;
    direction?: "TB" | "LR";
    nodes?: Array<{
      key: string;
      label: string;
      shape?: string;
      fill?: string;
      stroke?: string;
      tableRows?: string[];
    }>;
    edges?: Array<{
      from: string;
      to: string;
      label?: string;
      dashed?: boolean;
      fromArrow?: string;
      toArrow?: string;
    }>;
    count?: number;
    documentId?: string;
    flashcards?: Array<{
      id: string;
      front: string;
      back: string;
      cardType: string;
      documentId: string;
    }>;
  }>("/api/notes/canvas-ai", {
    method: "POST",
    body: payload,
    signal,
  });
}

export async function deleteHighlightApi(id: string) {
  return apiFetch<{ ok: boolean }>(`/api/highlights/${id}`, {
    method: "DELETE",
  });
}

export async function uploadNoteImageApi(file: File) {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/notes/assets", {
    method: "POST",
    body: form,
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    asset?: {
      fileName: string;
      url: string;
      contentType: string;
      size: number;
      markdown: string;
    };
  };
  if (!res.ok || !data.asset) {
    throw new Error(data.error || "Failed to upload image");
  }
  return data.asset;
}

export interface VaultFolderSyncSummary {
  directory: string;
  dryRun: boolean;
  pushedCreated: number;
  pushedUpdated: number;
  pulledCreated: number;
  pulledUpdated: number;
  trashedOnDisk: number;
  deletedInDb: number;
  unchanged: number;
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
}

export function getVaultSyncConfigApi() {
  return apiFetch<{ directory: string }>("/api/notes/vault/sync");
}

export function syncVaultFolderApi(payload: {
  directory: string;
  dryRun?: boolean;
}) {
  return apiFetch<{ result: VaultFolderSyncSummary }>("/api/notes/vault/sync", {
    method: "POST",
    body: payload,
  });
}
