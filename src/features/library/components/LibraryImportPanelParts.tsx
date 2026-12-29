"use client";

import type React from "react";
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
import type { VideoProgress } from "../api";
import type { UrlRenderMode } from "../schemas";
import { VideoImportProgress } from "./VideoImportProgress";
import { WebAdvancedOptionsBox } from "./WebImportOptions";

export function ImportModeTabs({
  videoMode,
  busy,
  onModeChange,
}: {
  videoMode: boolean;
  busy: boolean;
  onModeChange: (video: boolean) => void;
}) {
  const { t } = useApp();
  return (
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
  );
}

export function FileDropZone({
  busy,
  uploading,
  onUploadFiles,
}: {
  busy: boolean;
  uploading: boolean;
  onUploadFiles: (files: FileList | File[]) => void;
}) {
  const { t } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);

  return (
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
  );
}

export function UrlFieldHeader({
  videoMode,
  batchMode,
  busy,
  hasBatchHandler,
  onToggleBatch,
}: {
  videoMode: boolean;
  batchMode: boolean;
  busy: boolean;
  hasBatchHandler: boolean;
  onToggleBatch: () => void;
}) {
  const { t } = useApp();
  return (
    <div className="flex items-center justify-between gap-2">
      <label htmlFor="library-url" className="flex items-center gap-2 text-sm font-semibold">
        {videoMode ? <CirclePlay size={17} className="text-accent" /> : <Globe size={16} className="text-accent" />}
        {t(videoMode ? "videoLink" : "importUrl")}
      </label>
      {!videoMode && hasBatchHandler && (
        <button
          type="button"
          disabled={busy}
          onClick={onToggleBatch}
          className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-accent hover:underline"
        >
          <Layers className="h-3.5 w-3.5" />
          {t(batchMode ? "webSingleToggle" : "webBatchToggle")}
        </button>
      )}
    </div>
  );
}

export function BatchUrlInput({
  busy,
  importingUrl,
  batchText,
  batchCount,
  inputCls,
  onBatchTextChange,
}: {
  busy: boolean;
  importingUrl: boolean;
  batchText: string;
  batchCount: number;
  inputCls: string;
  onBatchTextChange: (value: string) => void;
}) {
  const { t } = useApp();
  return (
    <div className="space-y-2">
      <textarea
        id="library-url"
        rows={4}
        disabled={busy}
        value={batchText}
        onChange={(e) => onBatchTextChange(e.target.value)}
        placeholder={t("webBatchPlaceholder")}
        className={inputCls}
      />
      <div className="flex items-center justify-between">
        <span className="text-xs text-text-secondary">{batchCount} / 20 URLs</span>
        <button
          type="submit"
          disabled={busy || batchCount === 0}
          className="cursor-pointer rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-50"
        >
          {importingUrl ? t("importUrlBusy") : t("webBatchImportBtn")}
        </button>
      </div>
    </div>
  );
}

export function SingleUrlInput({
  videoMode,
  busy,
  importingUrl,
  urlInput,
  pastedText,
  pastedHtml,
  inputCls,
  onUrlChange,
}: {
  videoMode: boolean;
  busy: boolean;
  importingUrl: boolean;
  urlInput: string;
  pastedText: string | null;
  pastedHtml: string | undefined;
  inputCls: string;
  onUrlChange: (value: string) => void;
}) {
  const { t } = useApp();
  return (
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
        onChange={(e) => onUrlChange(e.target.value)}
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
  );
}

export function WebPasteAndAdvancedSection({
  busy,
  batchMode,
  pastedText,
  pastedHtml,
  showAdvanced,
  renderMode,
  maxForumPages,
  maxComments,
  archiveImages,
  autoClassify,
  pasteDraft,
  onPastedTextChange,
  onPastedHtmlChange,
  onToggleAdvanced,
  onRenderModeChange,
  onMaxForumPagesChange,
  onMaxCommentsChange,
  onArchiveImagesChange,
  onAutoClassifyChange,
}: {
  busy: boolean;
  batchMode: boolean;
  pastedText: string | null;
  pastedHtml: string | undefined;
  showAdvanced: boolean;
  renderMode: UrlRenderMode;
  maxForumPages: number;
  maxComments: number;
  archiveImages: boolean;
  autoClassify: boolean;
  pasteDraft: React.MutableRefObject<string>;
  onPastedTextChange: (value: string | null) => void;
  onPastedHtmlChange: (value: string | undefined) => void;
  onToggleAdvanced: () => void;
  onRenderModeChange: (mode: UrlRenderMode) => void;
  onMaxForumPagesChange: (n: number) => void;
  onMaxCommentsChange: (n: number) => void;
  onArchiveImagesChange: (v: boolean) => void;
  onAutoClassifyChange: (v: boolean) => void;
}) {
  const { t } = useApp();
  return (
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
              if (html && html.trim().length > 40) onPastedHtmlChange(html);
            }}
            onChange={(e) => {
              onPastedTextChange(e.target.value);
              if (!e.target.value.trim()) onPastedHtmlChange(undefined);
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
                onPastedHtmlChange(undefined);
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
            onClick={onToggleAdvanced}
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
          onRenderModeChange={onRenderModeChange}
          onMaxForumPagesChange={onMaxForumPagesChange}
          onMaxCommentsChange={onMaxCommentsChange}
          onArchiveImagesChange={onArchiveImagesChange}
          onAutoClassifyChange={onAutoClassifyChange}
        />
      )}
      <p className="text-[11px] text-text-muted">{t("webClipperTip")}</p>
    </>
  );
}

export function VideoSubmitBar({
  busy,
  importingUrl,
  videoId,
  pastedText,
  videoProgress,
  onCancelVideo,
}: {
  busy: boolean;
  importingUrl: boolean;
  videoId: string | null;
  pastedText: string | null;
  videoProgress: VideoProgress | null;
  onCancelVideo: () => void;
}) {
  const { t } = useApp();
  return (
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
  );
}

export function ImportErrorBanner({
  errorMsg,
  failedFiles,
  uploading,
  onRetry,
  onOpenRichPaste,
}: {
  errorMsg: string;
  failedFiles: File[];
  uploading: boolean;
  onRetry: (files: File[]) => void;
  onOpenRichPaste?: () => void;
}) {
  const { t } = useApp();
  const suggestPaste = Boolean(
    onOpenRichPaste &&
      /facebook|đăng nhập|sign-in|login|dán|paste|chromium|javascript|clipper/i.test(errorMsg)
  );
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg bg-danger-soft px-3 py-2 text-xs font-medium text-danger">
      <AlertCircle className="h-4 w-4 shrink-0" />
      <span className="min-w-0 flex-1 break-words">{errorMsg}</span>
      {suggestPaste && (
        <button
          type="button"
          onClick={onOpenRichPaste}
          className="shrink-0 cursor-pointer rounded-md bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-foreground hover:bg-accent-hover"
        >
          {t("webQuickRichPaste")}
        </button>
      )}
      {failedFiles.length > 0 && (
        <button
          type="button"
          className="underline shrink-0 cursor-pointer"
          disabled={uploading}
          onClick={() => onRetry(failedFiles)}
        >
          {t("retryUploads")}
        </button>
      )}
    </div>
  );
}
