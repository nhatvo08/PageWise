"use client";

import { useRef, useState } from "react";
import { AlertCircle, CirclePlay, Files, Globe, Play, Loader2, Upload } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { extractYouTubeVideoId } from "@/lib/adapters/youtube-url";
import type { VideoProgress } from "../api";
import { VideoImportProgress } from "./VideoImportProgress";
import { VideoImportFields } from "./VideoImportFields";
import type { UrlRenderMode, VideoOptions } from "../schemas";
import { UrlRenderSelect } from "./UrlRenderSelect";

export interface LibraryImportPanelProps {
  videoMode: boolean;
  videoOptions: VideoOptions;
  onVideoOptionsChange: (options: VideoOptions) => void;
  onModeChange: (video: boolean) => void;
  uploading: boolean;
  importingUrl: boolean;
  videoProgress: VideoProgress | null;
  onCancelVideo: () => void;
  pastedText: string | null;
  onPastedTextChange: (value: string | null) => void;
  urlInput: string;
  folderInput: string;
  tagsInput: string;
  errorMsg: string | null;
  failedFiles: File[];
  onUrlInputChange: (value: string) => void;
  onFolderInputChange: (value: string) => void;
  onTagsInputChange: (value: string) => void;
  onUploadFiles: (files: FileList | File[]) => void;
  onImportUrl: (e: React.FormEvent, mode: UrlRenderMode, options?: VideoOptions) => void;
}

export function LibraryImportPanel({
  videoMode,
  videoOptions,
  onVideoOptionsChange,
  onModeChange,
  uploading,
  importingUrl,
  videoProgress,
  onCancelVideo,
  pastedText,
  onPastedTextChange,
  urlInput,
  folderInput,
  tagsInput,
  errorMsg,
  failedFiles,
  onUrlInputChange,
  onFolderInputChange,
  onTagsInputChange,
  onUploadFiles,
  onImportUrl,
}: LibraryImportPanelProps) {
  const { t } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [renderMode, setRenderMode] = useState<UrlRenderMode>("auto");
  const videoId = extractYouTubeVideoId(urlInput);
  const pasteDraft = useRef("");
  const busy = uploading || importingUrl;

  const input = "w-full min-w-0 rounded-lg border border-border-strong bg-bg-primary px-3 py-2.5 text-sm focus:border-accent";
  const metadata = (
    <div className="grid min-w-0 grid-cols-1 gap-2 @sm:grid-cols-2">
      <input className={input} disabled={busy} value={folderInput} aria-label={t("folderLabel")}
        onChange={e => onFolderInputChange(e.target.value)} placeholder={t("folderLabel")} />
      <input className={input} disabled={busy} value={tagsInput} aria-label={t("tagsLabel")}
        onChange={e => onTagsInputChange(e.target.value)} placeholder={t("tagsLabel")} />
    </div>
  );

  return (
    <section className="@container rounded-2xl border border-border-subtle bg-bg-elevated shadow-sm">
      <div className="flex gap-3 border-b border-border-subtle px-4 sm:gap-6 sm:px-6">
        {[false, true].map(isVideo => {
          const Icon = isVideo ? CirclePlay : Files;
          return (
            <button key={String(isVideo)} type="button" disabled={busy} aria-pressed={videoMode === isVideo}
              className="flex cursor-pointer items-center gap-2 py-3.5 text-[13px] font-semibold text-text-secondary transition-colors hover:text-text-primary aria-pressed:shadow-[inset_0_-2px_var(--accent)] aria-pressed:text-accent"
              onClick={() => onModeChange(isVideo)}>
              <Icon size={16} />{t(isVideo ? "videoLearn" : "libraryFilesWeb")}
            </button>
          );
        })}
      </div>
      <div className="space-y-4 p-4 sm:p-6">
        <div className={videoMode ? "" : "grid grid-cols-1 gap-5 @3xl:grid-cols-2"}>
          {!videoMode && <>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.md,.markdown,.mdx,.txt,.docx,.epub,.html,.htm,.pptx,.srt,.vtt"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  onUploadFiles(e.target.files);
                  e.target.value = "";
                }
              }}
            />
            <button
              type="button"
              disabled={busy}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                if (e.dataTransfer.files?.length) {
                  onUploadFiles(e.dataTransfer.files);
                }
              }}
              onClick={() => !uploading && fileInputRef.current?.click()}
              className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors cursor-pointer"
              style={{
                borderColor: dragOver ? "var(--accent)" : "var(--border-strong)",
                backgroundColor: dragOver ? "var(--accent-soft)" : "var(--bg-primary)",
              }}
            >
              {uploading ? (
                <Loader2
                  className="h-7 w-7 animate-spin mb-2"
                  style={{ color: "var(--accent)" }}
                />
              ) : (
                <Upload className="h-7 w-7 mb-2" style={{ color: "var(--accent)" }} />
              )}
              <span className="text-sm font-semibold">{t("dropzoneTitle")}</span>
              <span
                className="mt-1 text-xs max-w-md"
                style={{ color: "var(--text-secondary)" }}
              >
                {t("dropzoneSubtitle")}
              </span>
            </button>
          </>}
          <form aria-busy={importingUrl} className="@container/form min-w-0 space-y-4"
            onSubmit={e => {
              if (videoMode && !videoId) return e.preventDefault();
              onImportUrl(e, renderMode, videoId ? { videoMode: "auto", ...videoOptions } : undefined);
            }}>
            <div className="space-y-2">
              <label htmlFor="library-url" className="flex items-center gap-2 text-sm font-semibold">
                {videoMode ? <CirclePlay size={17} className="text-accent" /> : <Globe size={16} className="text-accent" />}
                {t(videoMode ? "videoLink" : "importUrl")}
              </label>
              <div className="flex gap-2">
                <input id="library-url" type="text" inputMode="url" autoCapitalize="none" spellCheck={false}
                  disabled={busy} aria-describedby="library-url-hint" value={urlInput}
                  onChange={e => onUrlInputChange(e.target.value)}
                  placeholder={videoMode ? "https://www.youtube.com/watch?v=…" : t("importUrlPlaceholder")}
                  className={input} />
                {!videoMode && <button type="submit"
                  disabled={busy || !urlInput.trim() || (pastedText !== null && !pastedText.trim())}
                  className="shrink-0 cursor-pointer rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-accent-hover disabled:opacity-50">
                  {importingUrl ? t("importUrlBusy") : t("importUrlBtn")}
                </button>}
              </div>
              <p id="library-url-hint" className={videoMode && urlInput.trim() && !videoId ? "text-xs text-danger" : "text-xs text-text-secondary"}>
                {videoMode ? t(urlInput.trim() && !videoId ? "videoInvalid" : "videoHint")
                  : t(pastedText === null ? "importUrlHint" : "importUrlPasteHint")}
              </p>
            </div>
            {videoMode ? (
              <VideoImportFields key={videoId} value={videoOptions} onChange={onVideoOptionsChange} busy={busy}
                text={pastedText} onText={onPastedTextChange} />
            ) : <>
              {pastedText === null ? (
                <UrlRenderSelect value={renderMode} onChange={setRenderMode} disabled={busy} />
              ) : (
                <textarea
                  aria-label={t("importUrlPaste")}
                  rows={5}
                  value={pastedText}
                  disabled={busy}
                  onChange={(e) => onPastedTextChange(e.target.value)}
                  className="w-full rounded-lg border border-border-subtle bg-bg-primary px-3 py-2 text-sm focus:border-accent"
                />
              )}
              <button
                type="button"
                disabled={busy}
                aria-expanded={pastedText !== null}
                onClick={() => {
                  if (pastedText !== null) pasteDraft.current = pastedText;
                  onPastedTextChange(pastedText === null ? pasteDraft.current : null);
                }}
                className="text-xs text-accent hover:underline cursor-pointer"
              >
                {t(pastedText === null ? "importUrlPaste" : "importUrlAuto")}
              </button>
            </>}
            {metadata}
            {videoMode && <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border-subtle pt-4 pr-8 sm:pr-0">
              {videoProgress && <div className="min-w-0 flex-[1_1_18rem]">
                <VideoImportProgress progress={videoProgress} cancel={onCancelVideo} />
              </div>}
              <button type="submit" disabled={busy || !videoId || (pastedText !== null && !pastedText.trim())}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50 @sm/form:w-auto">
                {importingUrl ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} fill="currentColor" />}
                {t(importingUrl ? "importUrlBusy" : "videoCreate")}
              </button>
            </div>}
          </form>
        </div>
        {errorMsg && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg bg-danger-soft px-3 py-2 text-xs font-medium text-danger"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="break-words min-w-0">{errorMsg}</span>
            {failedFiles.length > 0 && (
              <button
                type="button"
                className="underline shrink-0 cursor-pointer"
                disabled={uploading}
                onClick={() => onUploadFiles(failedFiles)}
              >
                {t("retryUploads")}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
