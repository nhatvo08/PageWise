"use client";

import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { ApiClientError } from "@/shared/api/http-client";
import { extractYouTubeVideoId } from "@/lib/adapters/youtube-url";
import type { ImportUrlInput } from "../schemas";
import { importDocumentUrl, importVideoSteps, type VideoDraft, type VideoProgress } from "../api";

export function useVideoImport() {
  const { t, locale } = useApp();
  const [progress, setProgress] = useState<VideoProgress | null>(null);
  const controller = useRef<AbortController | null>(null);
  const draft = useRef<VideoDraft | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  async function run(input: ImportUrlInput) {
    const { videoMode } = input;
    const videoId = extractYouTubeVideoId(input.url);
    if (!videoId || input.pastedText || (videoMode !== "auto" && videoMode !== "speech")) {
      draft.current = null;
      return importDocumentUrl(input, locale);
    }
    const key = JSON.stringify([videoId, videoMode, locale, input.videoTitle]);
    if (draft.current?.key !== key) draft.current = { key, parts: [] };
    const current = new AbortController();
    controller.current = current;
    try {
      const result = await importVideoSteps({ ...input, url: "https://www.youtube.com/watch?v=" + videoId,
        videoMode, pastedText: undefined }, locale, draft.current, setProgress, current.signal);
      draft.current = null;
      return result;
    } catch (error) {
      if (error instanceof ApiClientError && error.code === "NO_SPEECH") draft.current = null;
      const suffix = draft.current?.parts.length ? " " + t("videoRetryHint") : "";
      if (current.signal.aborted) throw new ApiClientError(408, t("videoCancelled") + suffix);
      if (error instanceof ApiClientError) throw new ApiClientError(error.status, error.message + suffix);
      throw new ApiClientError(503, t("importUrlFetchError") + suffix);
    } finally {
      controller.current = null;
      setProgress(null);
    }
  }
  return { run, progress, cancel: () => controller.current?.abort() };
}
