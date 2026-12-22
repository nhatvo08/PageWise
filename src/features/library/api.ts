import { apiFetch } from "@/shared/api/http-client";
import type { TranscriptCue } from "@/lib/adapters/subtitles";
import type { SpeechPlan, SpeechRequest, SpeechStart } from "./speech-schemas";
import type { Locale } from "@/lib/i18n/translations";
import type { ImportUrlInput } from "./schemas";

export function importDocumentUrl(input: ImportUrlInput, locale: Locale) {
  return apiFetch<{ id: string }>("/api/documents/import-url", {
    method: "POST",
    headers: { "Accept-Language": locale },
    body: input,
  });
}

export interface VideoDraft {
  key: string;
  plan?: SpeechPlan;
  parts: TranscriptCue[][];
}

export interface VideoProgress {
  phase: "lookup" | "listening" | "saving";
  completed: number;
  total: number;
}

export async function importVideoSteps(
  input: Extract<SpeechRequest, { action: "begin" }>["input"], locale: Locale,
  draft: VideoDraft, progress: (state: VideoProgress) => void, signal: AbortSignal
) {
  function step<T>(body: SpeechRequest) {
    signal.throwIfAborted();
    return apiFetch<T>("/api/documents/video-transcription", {
      method: "POST", headers: { "Accept-Language": locale }, body, signal,
    });
  }

  if (!draft.plan) {
    progress({ phase: "lookup", completed: 0, total: 0 });
    const result = await step<SpeechStart>({ action: "begin", input });
    if ("id" in result) return result;
    draft.plan = result.plan;
  }
  const { plan, parts } = draft;
  for (const clip of plan.clips.slice(parts.length)) {
    progress({ phase: "listening", completed: clip.start, total: plan.duration });
    const result = await step<{ cues: TranscriptCue[] }>({ action: "clip", url: input.url, clip });
    parts.push(result.cues);
  }
  progress({ phase: "saving", completed: plan.duration, total: plan.duration });
  return step<{ id: string }>({ action: "finish", input, plan, parts });
}
