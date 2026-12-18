import { apiFetch } from "@/shared/api/http-client";
import type { VisionAction } from "./schemas";

export async function analyzeVisionImageApi(payload: {
  documentId: string;
  unitIndex: number;
  unitLabel: string;
  action: VisionAction;
  imageDataUrl: string;
  customPrompt?: string;
  locale: "vi" | "en";
}) {
  return apiFetch<{
    action: VisionAction;
    markdown: string;
    flashcard?: { front: string; back: string } | null;
    providerName?: string;
    model?: string;
  }>("/api/ai/vision", {
    method: "POST",
    body: payload,
  });
}

export async function runPdfPageOcrApi(
  documentId: string,
  payload: {
    unitIndex: number;
    unitLabel?: string;
    imageDataUrl: string;
    providerId?: string;
    locale: "vi" | "en";
  }
) {
  return apiFetch<{
    unitIndex: number;
    extractedChars: number;
    chunksCreated: number;
    ocrStatus: "none" | "needed" | "processing" | "done" | "failed";
    remainingScannedPages: number[];
    providerName?: string;
    model?: string;
  }>(`/api/documents/${encodeURIComponent(documentId)}/ocr`, {
    method: "POST",
    body: payload,
  });
}
