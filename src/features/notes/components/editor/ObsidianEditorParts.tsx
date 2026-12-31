"use client";

import type { EditorView } from "@codemirror/view";
import { uploadNoteImageApi } from "../../api";
import { uploadNoteAttachmentApi } from "../../vault-extras-api";

export function countWordsFast(text: string): number {
  let count = 0;
  let inWord = false;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    const isSpace =
      c === 32 || c === 10 || c === 13 || c === 9 || c === 12 || c === 11;
    if (isSpace) {
      inWord = false;
    } else if (!inWord) {
      inWord = true;
      count++;
    }
  }
  return count;
}

function formatByteSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

interface UploadImagesParams {
  files: File[];
  insertPos?: number;
  noteId?: string | null;
  forceAttachment?: boolean;
  mountedRef: React.MutableRefObject<boolean>;
  viewRef: React.MutableRefObject<EditorView | null>;
  onChangeRef: React.MutableRefObject<(next: string) => void>;
  initialValueRef: React.MutableRefObject<string>;
  errorTimerRef: React.MutableRefObject<ReturnType<typeof setTimeout> | null>;
  setUploadingImage: React.Dispatch<React.SetStateAction<boolean>>;
  setUploadError: React.Dispatch<React.SetStateAction<string | null>>;
  fallbackErrorMsg: string;
}

const DIRECT_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

export async function uploadAndInsertEditorImages({
  files,
  insertPos,
  noteId,
  forceAttachment = false,
  mountedRef,
  viewRef,
  onChangeRef,
  initialValueRef,
  errorTimerRef,
  setUploadingImage,
  setUploadError,
  fallbackErrorMsg,
}: UploadImagesParams) {
  if (files.length === 0) return;

  setUploadingImage(true);
  setUploadError(null);
  if (errorTimerRef.current) {
    clearTimeout(errorTimerRef.current);
    errorTimerRef.current = null;
  }

  try {
    const uploadedMarkdowns: string[] = [];
    for (const file of files) {
      if (!forceAttachment && DIRECT_IMAGE_TYPES.has(file.type)) {
        const asset = await uploadNoteImageApi(file);
        uploadedMarkdowns.push(asset.markdown);
      } else {
        const att = await uploadNoteAttachmentApi(file, noteId ?? null);
        uploadedMarkdowns.push(att.markdown);
      }
    }

    if (!mountedRef.current) return;
    const snippet = `\n${uploadedMarkdowns.join("\n")}\n`;
    const view = viewRef.current;
    if (view) {
      const pos =
        insertPos !== undefined
          ? Math.max(0, Math.min(view.state.doc.length, insertPos))
          : view.state.selection.main.to;
      view.dispatch({
        changes: { from: pos, to: pos, insert: snippet },
        selection: { anchor: pos + snippet.length },
      });
      view.focus();
    } else {
      onChangeRef.current(`${initialValueRef.current}${snippet}`);
    }
  } catch (err) {
    if (!mountedRef.current) return;
    setUploadError(err instanceof Error ? err.message : fallbackErrorMsg);
    errorTimerRef.current = setTimeout(() => {
      if (mountedRef.current) setUploadError(null);
      errorTimerRef.current = null;
    }, 4500);
  } finally {
    if (mountedRef.current) setUploadingImage(false);
  }
}

export function LargeNoteNoticeBar({
  valueBytes,
  forceFullLargeNote,
  onToggleFull,
  noticeText,
  useLightText,
  enableFullText,
}: {
  valueBytes: number;
  forceFullLargeNote: boolean;
  onToggleFull: () => void;
  noticeText: string;
  useLightText: string;
  enableFullText: string;
}) {
  return (
    <div
      className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px]"
      style={{
        backgroundColor: "color-mix(in srgb, var(--accent-soft) 55%, var(--bg-secondary))",
        borderColor: "var(--border-subtle)",
        color: "var(--text-secondary)",
      }}
    >
      <span>
        {noticeText} ({formatByteSize(valueBytes)})
      </span>
      <button
        type="button"
        onClick={onToggleFull}
        className="rounded px-2 py-0.5 font-semibold cursor-pointer hover:opacity-85"
        style={{
          backgroundColor: "var(--bg-elevated)",
          color: "var(--accent)",
        }}
      >
        {forceFullLargeNote ? useLightText : enableFullText}
      </button>
    </div>
  );
}

export function EditorStatusBar({
  valueLength,
  valueBytes,
  wordCount,
  readingMinutes,
  wordsLabel,
  charsLabel,
  readingTimeLabel,
}: {
  valueLength: number;
  valueBytes: number;
  wordCount: number;
  readingMinutes: number;
  wordsLabel: string;
  charsLabel: string;
  readingTimeLabel: string;
}) {
  return (
    <div
      className="flex shrink-0 items-center justify-end gap-3 border-t px-3 py-1 text-[10.5px]"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
        color: "var(--text-muted)",
      }}
    >
      {valueLength > 50_000 && (
        <>
          <span>{formatByteSize(valueBytes)}</span>
          <span aria-hidden="true">·</span>
        </>
      )}
      <span>
        {wordCount} {wordsLabel}
      </span>
      <span aria-hidden="true">·</span>
      <span>
        {valueLength} {charsLabel}
      </span>
      <span aria-hidden="true">·</span>
      <span>
        ~{readingMinutes} {readingTimeLabel}
      </span>
    </div>
  );
}
