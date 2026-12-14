import { apiFetch } from "@/shared/api/http-client";
import type { HighlightItem, NoteItem } from "@/contracts";
import type { CreateNoteInput, NoteAiInput, UpdateNoteInput } from "./schemas";

export async function fetchNotesApi(params: {
  documentId?: string;
  includeHighlights?: boolean;
}) {
  const sp = new URLSearchParams();
  if (params.documentId) sp.set("documentId", params.documentId);
  if (params.includeHighlights) sp.set("includeHighlights", "true");
  return apiFetch<{
    notes: NoteItem[];
    highlights?: HighlightItem[];
    documents?: Array<{ id: string; title: string }>;
  }>(`/api/notes?${sp.toString()}`);
}

export async function createNoteApi(payload: Partial<CreateNoteInput> & { documentId: string }) {
  return apiFetch<{ note: NoteItem }>("/api/notes", {
    method: "POST",
    body: payload,
  });
}

export async function updateNoteApi(id: string, payload: UpdateNoteInput) {
  return apiFetch<{ note: NoteItem }>(`/api/notes/${id}`, {
    method: "PATCH",
    body: payload,
  });
}

export async function deleteNoteApi(id: string) {
  return apiFetch<{ ok: boolean }>(`/api/notes/${id}`, {
    method: "DELETE",
  });
}

export async function runNoteAiApi(payload: Partial<NoteAiInput> & {
  action: NoteAiInput["action"];
  documentId: string;
}) {
  return apiFetch<{
    action: NoteAiInput["action"];
    markdown?: string;
    score?: number;
    verdict?: string;
    flashcards?: unknown[];
  }>("/api/notes/ai", {
    method: "POST",
    body: payload,
  });
}

export async function deleteHighlightApi(id: string) {
  return apiFetch<{ ok: boolean }>(`/api/highlights/${id}`, {
    method: "DELETE",
  });
}
