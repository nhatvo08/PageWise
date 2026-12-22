import { apiFetch } from "@/shared/api/http-client";
import type {
  ArtifactRevisionItem,
  CreateArtifactRevisionInput,
  StudioArtifact,
} from "./schemas";
import type { ArtifactExportRequest } from "./structured-types";

export async function fetchArtifactRevisionsApi(
  sessionId: string,
  artifactKey?: string
): Promise<ArtifactRevisionItem[]> {
  const params = new URLSearchParams({ sessionId });
  if (artifactKey) params.set("artifactKey", artifactKey);
  const data = await apiFetch<{ revisions: ArtifactRevisionItem[] }>(
    `/api/chat/artifacts/revisions?${params.toString()}`
  );
  return data.revisions ?? [];
}

export async function createArtifactRevisionApi(
  input: CreateArtifactRevisionInput
): Promise<ArtifactRevisionItem> {
  const data = await apiFetch<{ revision: ArtifactRevisionItem }>(
    "/api/chat/artifacts/revisions",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }
  );
  return data.revision;
}

export async function deleteArtifactRevisionApi(id: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(
    `/api/chat/artifacts/revisions?id=${encodeURIComponent(id)}`,
    { method: "DELETE" }
  );
}

export async function inspectStoredArtifactApi(
  source: "generated" | "workspace" | "attachment",
  ref: string,
  displayName?: string
): Promise<StudioArtifact> {
  const params = new URLSearchParams({ source, ref });
  if (displayName) params.set("name", displayName);
  const data = await apiFetch<{ artifact: StudioArtifact }>(
    `/api/chat/artifacts/inspect?${params.toString()}`
  );
  return data.artifact;
}

export async function exportArtifactBinaryApi(
  req: ArtifactExportRequest
): Promise<Blob> {
  const res = await fetch("/api/chat/artifacts/export", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
  if (!res.ok) {
    throw new Error(`Export failed (${res.status})`);
  }
  return res.blob();
}
