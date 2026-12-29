import { apiFetch } from "@/shared/api/http-client";
import type {
  AcquisitionContextItem,
  ClaimItem,
  ClaimRevisionItem,
  CreateClaimInput,
  CreateKnowledgeEdgeInput,
  KnowledgeEdgeItem,
  MemoryOverview,
  NoteRevisionItem,
  ReviseClaimInput,
  UpsertAcquisitionContextInput,
} from "./schemas";

export function fetchMemoryOverview(): Promise<MemoryOverview> {
  return apiFetch<MemoryOverview>("/api/memory");
}

export function createClaimApi(input: CreateClaimInput): Promise<ClaimItem> {
  return apiFetch<ClaimItem>("/api/memory/claims", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function reviseClaimApi(
  claimId: string,
  input: ReviseClaimInput
): Promise<{ claim: ClaimItem; revision: ClaimRevisionItem }> {
  return apiFetch<{ claim: ClaimItem; revision: ClaimRevisionItem }>(
    `/api/memory/claims/${encodeURIComponent(claimId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    }
  );
}

export function deleteClaimApi(claimId: string): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(
    `/api/memory/claims/${encodeURIComponent(claimId)}`,
    { method: "DELETE" }
  );
}

export function upsertAcquisitionContextApi(
  input: UpsertAcquisitionContextInput
): Promise<AcquisitionContextItem> {
  return apiFetch<AcquisitionContextItem>("/api/memory/contexts", {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function createKnowledgeEdgeApi(
  input: CreateKnowledgeEdgeInput
): Promise<KnowledgeEdgeItem> {
  return apiFetch<KnowledgeEdgeItem>("/api/memory/edges", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deleteKnowledgeEdgeApi(edgeId: string): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(
    `/api/memory/edges?id=${encodeURIComponent(edgeId)}`,
    { method: "DELETE" }
  );
}

export function fetchNoteRevisionsApi(noteId: string): Promise<{
  revisions: NoteRevisionItem[];
}> {
  return apiFetch<{ revisions: NoteRevisionItem[] }>(
    `/api/memory/note-revisions?noteId=${encodeURIComponent(noteId)}`
  );
}

export function createNoteSnapshotApi(
  noteId: string,
  changeSummary = ""
): Promise<NoteRevisionItem> {
  return apiFetch<NoteRevisionItem>("/api/memory/note-revisions", {
    method: "POST",
    body: JSON.stringify({ action: "snapshot", noteId, changeSummary }),
  });
}

export function restoreNoteRevisionApi(
  noteId: string,
  revisionId: string
): Promise<{ noteId: string; title: string; content: string; restoredFromId: string }> {
  return apiFetch("/api/memory/note-revisions", {
    method: "POST",
    body: JSON.stringify({ action: "restore", noteId, revisionId }),
  });
}
