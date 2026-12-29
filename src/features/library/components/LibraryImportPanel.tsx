"use client";

import { useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { usePreferences } from "@/features/settings";
import { extractYouTubeVideoId } from "@/lib/adapters/youtube-url";
import type { VideoProgress } from "../api";
import type { UrlRenderMode, VideoOptions } from "../schemas";
import { VideoImportFields } from "./VideoImportFields";
import { UrlPreviewBadge } from "./UrlPreviewBadge";
import {
  ImportFeedbackBanners,
  type BatchResultRow,
  type DuplicateMatch,
  type WebImportAdvancedOptions,
} from "./WebImportOptions";
import {
  BatchUrlInput,
  FileDropZone,
  ImportErrorBanner,
  ImportModeTabs,
  SingleUrlInput,
  UrlFieldHeader,
  VideoSubmitBar,
  WebPasteAndAdvancedSection,
} from "./LibraryImportPanelParts";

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
  const [renderMode, setRenderMode] = useState<UrlRenderMode>("auto");
  const [batchMode, setBatchMode] = useState(false);
  const [batchText, setBatchText] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [maxForumPages, setMaxForumPages] = useState<number>(
    Math.max(1, Math.min(5, Number(prefs.webMaxForumPages) || 1))
  );
  const [maxComments, setMaxComments] = useState<number>(
    Math.max(10, Math.min(300, Number(prefs.webMaxComments) || 100))
  );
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
  const urlHintKey = videoMode
    ? urlInput.trim() && !videoId
      ? "videoInvalid"
      : "videoHint"
    : pastedText === null
      ? "importUrlHint"
      : "webRichPasteHint";

  const handleSubmit = (e: React.FormEvent) => {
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
  };

  return (
    <section className="@container rounded-2xl border border-border-subtle bg-bg-elevated shadow-sm">
      <ImportModeTabs videoMode={videoMode} busy={busy} onModeChange={onModeChange} />

      <div className="space-y-4 p-4 sm:p-6">
        <div className={videoMode ? "" : "grid grid-cols-1 gap-5 @3xl:grid-cols-2"}>
          {!videoMode && (
            <FileDropZone busy={busy} uploading={uploading} onUploadFiles={onUploadFiles} />
          )}

          <form aria-busy={importingUrl} className="@container/form min-w-0 space-y-3.5" onSubmit={handleSubmit}>
            <div className="space-y-2">
              <UrlFieldHeader
                videoMode={videoMode}
                batchMode={batchMode}
                busy={busy}
                hasBatchHandler={Boolean(onBatchImportUrls)}
                onToggleBatch={() => {
                  setBatchMode((prev) => !prev);
                  onDismissDuplicate?.();
                }}
              />

              {!videoMode && batchMode ? (
                <BatchUrlInput
                  busy={busy}
                  importingUrl={importingUrl}
                  batchText={batchText}
                  batchCount={batchUrls.length}
                  inputCls={inputCls}
                  onBatchTextChange={setBatchText}
                />
              ) : (
                <SingleUrlInput
                  videoMode={videoMode}
                  busy={busy}
                  importingUrl={importingUrl}
                  urlInput={urlInput}
                  pastedText={pastedText}
                  pastedHtml={pastedHtml}
                  inputCls={inputCls}
                  onUrlChange={(value) => {
                    onUrlInputChange(value);
                    onDismissDuplicate?.();
                  }}
                />
              )}

              {!videoMode && !batchMode && urlInput.trim() && (
                <UrlPreviewBadge urlInput={urlInput} />
              )}

              <p
                id="library-url-hint"
                className={videoMode && urlInput.trim() && !videoId ? "text-xs text-danger" : "text-xs text-text-secondary"}
              >
                {t(urlHintKey)}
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
              <WebPasteAndAdvancedSection
                busy={busy}
                batchMode={batchMode}
                pastedText={pastedText}
                pastedHtml={pastedHtml}
                showAdvanced={showAdvanced}
                renderMode={renderMode}
                maxForumPages={maxForumPages}
                maxComments={maxComments}
                archiveImages={archiveImages}
                autoClassify={autoClassify}
                pasteDraft={pasteDraft}
                onPastedTextChange={onPastedTextChange}
                onPastedHtmlChange={setPastedHtml}
                onToggleAdvanced={() => setShowAdvanced((prev) => !prev)}
                onRenderModeChange={setRenderMode}
                onMaxForumPagesChange={setMaxForumPages}
                onMaxCommentsChange={setMaxComments}
                onArchiveImagesChange={setArchiveImages}
                onAutoClassifyChange={setAutoClassify}
              />
            )}

            <div className="grid min-w-0 grid-cols-1 gap-2 @sm:grid-cols-2">
              <input
                className={inputCls}
                disabled={busy}
                value={folderInput}
                aria-label={t("folderLabel")}
                onChange={(e) => onFolderInputChange(e.target.value)}
                placeholder={t("folderLabel")}
              />
              <input
                className={inputCls}
                disabled={busy}
                value={tagsInput}
                aria-label={t("tagsLabel")}
                onChange={(e) => onTagsInputChange(e.target.value)}
                placeholder={t("tagsLabel")}
              />
            </div>

            {videoMode && (
              <VideoSubmitBar
                busy={busy}
                importingUrl={importingUrl}
                videoId={videoId}
                pastedText={pastedText}
                videoProgress={videoProgress}
                onCancelVideo={onCancelVideo}
              />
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
          <ImportErrorBanner
            errorMsg={errorMsg}
            failedFiles={failedFiles}
            uploading={uploading}
            onRetry={onUploadFiles}
            onOpenRichPaste={
              !videoMode && !batchMode && pastedText === null
                ? () => onPastedTextChange("")
                : undefined
            }
          />
        )}
      </div>
    </section>
  );
}
