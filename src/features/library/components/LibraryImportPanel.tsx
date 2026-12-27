"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  CirclePlay,
  Files,
  Globe,
  Layers,
  Loader2,
  Play,
  Upload,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { usePreferences } from "@/features/settings";
import { extractYouTubeVideoId } from "@/lib/adapters/youtube-url";
import type { VideoProgress } from "../api";
import type { UrlRenderMode, VideoOptions } from "../schemas";
import { VideoImportFields } from "./VideoImportFields";
import { VideoImportProgress } from "./VideoImportProgress";
import {
  ImportFeedbackBanners,
  WebAdvancedOptionsBox,
  type BatchResultRow,
  type DuplicateMatch,
  type WebImportAdvancedOptions,
} from "./WebImportOptions";

export type { BatchResultRow, DuplicateMatch, WebImportAdvancedOptions };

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
  duplicateMatch?: DuplicateMatch | null;
  batchResults?: BatchResultRow[];
  onDismissDuplicate?: () => void;
  onResolveDuplicate?: (action: "update" | "create") => void;
  onUrlInputChange: (value: string) => void;
  onFolderInputChange: (value: string) => void;
  onTagsInputChange: (value: string) => void;
  onUploadFiles: (files: FileList | File[]) => void;
  onImportUrl: (
    e: React.FormEvent,
    mode: UrlRenderMode,
    options?: VideoOptions,
    webAdvanced?: WebImportAdvancedOptions
  ) => void;
  onBatchImportUrls?: (
    urls: string[],
    mode: UrlRenderMode,
    webAdvanced: WebImportAdvancedOptions
  ) => void;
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
  duplicateMatch,
  batchResults = [],
  onDismissDuplicate,
  onResolveDuplicate,
  onUrlInputChange,
  onFolderInputChange,
  onTagsInputChange,
  onUploadFiles,
  onImportUrl,
  onBatchImportUrls,
}: LibraryImportPanelProps) {
  const { t } = useApp();
  const prefs = usePreferences();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [renderMode, setRenderMode] = useState<UrlRenderMode>("auto");
  const [batchMode, setBatchMode] = useState(false);
  const [batchText, setBatchText] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [maxForumPages, setMaxForumPages] = useState<number>(prefs.webMaxForumPages || 1);
  const [maxComments, setMaxComments] = useState<number>(prefs.webMaxComments || 100);
  const [archiveImages, setArchiveImages] = useState<boolean>(prefs.webArchiveImages !== false);
  const [autoClassify, setAutoClassify] = useState<boolean>(Boolean(prefs.webAiAutoTag));
  const [pastedHtml, setPastedHtml] = useState<string | undefined>(undefined);

  const videoId = extractYouTubeVideoId(urlInput);
  const pasteDraft = useRef("");
  const busy = uploading || importingUrl;
  const currentAdvanced: WebImportAdvancedOptions = {
    maxForumPages,
    maxComments,
    archiveImages,
    autoClassify,
    pastedHtml,
  };

  const inputCls =
    "w-full min-w-0 rounded-lg border border-border-strong bg-bg-primary px-3 py-2.5 text-sm focus:border-accent";
  const batchUrls = batchText.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);

  return (
    <section className="@container rounded-2xl border border-border-subtle bg-bg-elevated shadow-sm">
      <div className="flex gap-3 border-b border-border-subtle px-4 sm:gap-6 sm:px-6">
        {[false, true].map((isVideo) => {
          const Icon = isVideo ? CirclePlay : Files;
          return (
            <button
              key={String(isVideo)}
              type="button"
              disabled={busy}
              aria-pressed={videoMode === isVideo}
              className="flex cursor-pointer items-center gap-2 py-3.5 text-[13px] font-semibold text-text-secondary transition-colors hover:text-text-primary aria-pressed:shadow-[inset_0_-2px_var(--accent)] aria-pressed:text-accent"
              onClick={() => onModeChange(isVideo)}
            >
              <Icon size={16} />
              {t(isVideo ? "videoLearn" : "libraryFilesWeb")}
            </button>
          );
        })}
      </div>

      <div className="space-y-4 p-4 sm:p-6">
        <div className={videoMode ? "" : "grid grid-cols-1 gap-5 @3xl:grid-cols-2"}>
          {!videoMode && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                multiple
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
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  if (e.dataTransfer.files?.length) onUploadFiles(e.dataTransfer.files);
                }}
                onClick={() => !uploading && fileInputRef.current?.click()}
                className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors cursor-pointer"
                style={{
                  borderColor: dragOver ? "var(--accent)" : "var(--border-strong)",
                  backgroundColor: dragOver ? "var(--accent-soft)" : "var(--bg-primary)",
                }}
              >
                {uploading ? (
                  <Loader2 className="h-7 w-7 animate-spin mb-2" style={{ color: "var(--accent)" }} />
                ) : (
                  <Upload className="h-7 w-7 mb-2" style={{ color: "var(--accent)" }} />
                )}
                <span className="text-sm font-semibold">{t("dropzoneTitle")}</span>
                <span className="mt-1 text-xs max-w-md" style={{ color: "var(--text-secondary)" }}>
                  {t("dropzoneSubtitle")}
                </span>
              </button>
            </>
          )}

          <form
            aria-busy={importingUrl}
            className="@container/form min-w-0 space-y-3.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (!videoMode && batchMode && onBatchImportUrls) {
                if (batchUrls.length > 0) onBatchImportUrls(batchUrls, renderMode, currentAdvanced);
                return;
              }
              if (videoMode && !videoId) return;
              onImportUrl(
                e,
                renderMode,
                videoId ? { videoMode: "auto", ...videoOptions } : undefined,
                currentAdvanced
              );
            }}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="library-url" className="flex items-center gap-2 text-sm font-semibold">
                  {videoMode ? <CirclePlay size={17} className="text-accent" /> : <Globe size={16} className="text-accent" />}
                  {t(videoMode ? "videoLink" : "importUrl")}
                </label>
                {!videoMode && onBatchImportUrls && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => { setBatchMode((prev) => !prev); onDismissDuplicate?.(); }}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-accent hover:underline"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    {t(batchMode ? "webSingleToggle" : "webBatchToggle")}
                  </button>
                )}
              </div>

              {!videoMode && batchMode ? (
                <div className="space-y-2">
                  <textarea
                    id="library-url"
                    rows={4}
                    disabled={busy}
                    value={batchText}
                    onChange={(e) => setBatchText(e.target.value)}
                    placeholder={t("webBatchPlaceholder")}
                    className={inputCls}
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-text-secondary">{batchUrls.length} / 20 URLs</span>
                    <button
                      type="submit"
                      disabled={busy || batchUrls.length === 0}
                      className="cursor-pointer rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-50"
                    >
                      {importingUrl ? t("importUrlBusy") : t("webBatchImportBtn")}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    id="library-url"
                    type="text"
                    inputMode="url"
                    autoCapitalize="none"
                    spellCheck={false}
                    disabled={busy}
                    aria-describedby="library-url-hint"
                    value={urlInput}
                    onChange={(e) => { onUrlInputChange(e.target.value); onDismissDuplicate?.(); }}
                    placeholder={videoMode ? "https://www.youtube.com/watch?v=…" : t("importUrlPlaceholder")}
                    className={inputCls}
                  />
                  {!videoMode && (
                    <button
                      type="submit"
                      disabled={busy || !urlInput.trim() || (pastedText !== null && !pastedText.trim() && !pastedHtml)}
                      className="shrink-0 cursor-pointer rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-accent-hover disabled:opacity-50"
                    >
                      {importingUrl ? t("importUrlBusy") : t("importUrlBtn")}
                    </button>
                  )}
                </div>
              )}

              <p
                id="library-url-hint"
                className={videoMode && urlInput.trim() && !videoId ? "text-xs text-danger" : "text-xs text-text-secondary"}
              >
                {videoMode
                  ? t(urlInput.trim() && !videoId ? "videoInvalid" : "videoHint")
                  : t(pastedText === null ? "importUrlHint" : "webRichPasteHint")}
              </p>
            </div>

            {videoMode ? (
              <VideoImportFields
                key={videoId}
                value={videoOptions}
                onChange={onVideoOptionsChange}
                busy={busy}
                text={pastedText}
                onText={onPastedTextChange}
              />
            ) : (
              <>
                {pastedText !== null && !batchMode && (
                  <div className="space-y-1">
                    <textarea
                      aria-label={t("importUrlPaste")}
                      rows={5}
                      value={pastedText}
                      disabled={busy}
                      onPaste={(e) => {
                        const html = e.clipboardData.getData("text/html");
                        if (html && html.trim().length > 40) setPastedHtml(html);
                      }}
                      onChange={(e) => {
                        onPastedTextChange(e.target.value);
                        if (!e.target.value.trim()) setPastedHtml(undefined);
                      }}
                      className="w-full rounded-lg border border-border-subtle bg-bg-primary px-3 py-2 text-sm focus:border-accent"
                    />
                    {pastedHtml && (
                      <p className="text-[11px] font-medium text-accent">
                        ✓ Rich HTML captured ({Math.round(pastedHtml.length / 1024)} KB)
                      </p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 text-xs">
                  {!batchMode && (
                    <button
                      type="button"
                      disabled={busy}
                      aria-expanded={pastedText !== null}
                      onClick={() => {
                        if (pastedText !== null) {
                          pasteDraft.current = pastedText;
                          setPastedHtml(undefined);
                        }
                        onPastedTextChange(pastedText === null ? pasteDraft.current : null);
                      }}
                      className="cursor-pointer text-accent hover:underline"
                    >
                      {t(pastedText === null ? "importUrlPaste" : "importUrlAuto")}
                    </button>
                  )}
                  {pastedText === null && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setShowAdvanced((prev) => !prev)}
                      className="inline-flex cursor-pointer items-center gap-1 text-text-secondary hover:text-text-primary"
                    >
                      {showAdvanced ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      {t("webAdvancedOptions")}
                    </button>
                  )}
                </div>

                {showAdvanced && pastedText === null && (
                  <WebAdvancedOptionsBox
                    busy={busy}
                    renderMode={renderMode}
                    maxForumPages={maxForumPages}
                    maxComments={maxComments}
                    archiveImages={archiveImages}
                    autoClassify={autoClassify}
                    onRenderModeChange={setRenderMode}
                    onMaxForumPagesChange={setMaxForumPages}
                    onMaxCommentsChange={setMaxComments}
                    onArchiveImagesChange={setArchiveImages}
                    onAutoClassifyChange={setAutoClassify}
                  />
                )}
                <p className="text-[11px] text-text-muted">{t("webClipperTip")}</p>
              </>
            )}

            <div className="grid min-w-0 grid-cols-1 gap-2 @sm:grid-cols-2">
              <input className={inputCls} disabled={busy} value={folderInput} aria-label={t("folderLabel")}
                onChange={(e) => onFolderInputChange(e.target.value)} placeholder={t("folderLabel")} />
              <input className={inputCls} disabled={busy} value={tagsInput} aria-label={t("tagsLabel")}
                onChange={(e) => onTagsInputChange(e.target.value)} placeholder={t("tagsLabel")} />
            </div>

            {videoMode && (
              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border-subtle pt-4 pr-8 sm:pr-0">
                {videoProgress && (
                  <div className="min-w-0 flex-[1_1_18rem]">
                    <VideoImportProgress progress={videoProgress} cancel={onCancelVideo} />
                  </div>
                )}
                <button
                  type="submit"
                  disabled={busy || !videoId || (pastedText !== null && !pastedText.trim())}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50 @sm/form:w-auto"
                >
                  {importingUrl ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} fill="currentColor" />}
                  {t(importingUrl ? "importUrlBusy" : "videoCreate")}
                </button>
              </div>
            )}
          </form>
        </div>

        <ImportFeedbackBanners
          busy={busy}
          duplicateMatch={duplicateMatch}
          batchResults={batchResults}
          onResolveDuplicate={onResolveDuplicate}
        />

        {errorMsg && (
          <div role="alert" className="flex items-center gap-2 rounded-lg bg-danger-soft px-3 py-2 text-xs font-medium text-danger">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="break-words min-w-0">{errorMsg}</span>
            {failedFiles.length > 0 && (
              <button type="button" className="underline shrink-0 cursor-pointer" disabled={uploading} onClick={() => onUploadFiles(failedFiles)}>
                {t("retryUploads")}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
