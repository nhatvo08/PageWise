import { apiFetch } from "@/shared/api/http-client";
import type { TocItem, TocSource } from "@/lib/adapters/types";

export interface RedetectTocResponse {
  toc: TocItem[];
  source: TocSource;
  updatedChunks: number;
}

export interface UpdateTocResponse {
  toc: TocItem[];
  updatedChunks: number;
}

export function redetectDocumentTocApi(
  documentId: string,
  mode: "algorithm" | "ai",
  locale: "vi" | "en" = "vi"
): Promise<RedetectTocResponse> {
  return apiFetch<RedetectTocResponse>(`/api/documents/${documentId}/toc`, {
    method: "POST",
    body: { mode, locale },
  });
}

export function updateDocumentTocApi(
  documentId: string,
  toc: TocItem[]
): Promise<UpdateTocResponse> {
  return apiFetch<UpdateTocResponse>(`/api/documents/${documentId}/toc`, {
    method: "PUT",
    body: { toc },
  });
}
