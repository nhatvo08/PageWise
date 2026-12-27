"use client";

import React from "react";
import { Clipboard, ImagePlus, Layers, Loader2, Undo2, X } from "lucide-react";
import type { OcclusionHideMode, OcclusionMask } from "@/contracts";

export function readImageFileAsDataUrl(
  file: File,
  onLoaded: (dataUrl: string) => void
): void {
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === "string") {
      onLoaded(reader.result);
    }
  };
  reader.readAsDataURL(file);
}

export function buildNormalizedOcclusionMask(
  start: { x: number; y: number },
  clientX: number,
  clientY: number,
  rect: DOMRect,
  nextIndex: number
): OcclusionMask | null {
  if (rect.width <= 0 || rect.height <= 0) return null;
  const curX = Math.max(0, Math.min(rect.width, clientX - rect.left));
  const curY = Math.max(0, Math.min(rect.height, clientY - rect.top));
  const boxX = Math.min(start.x, curX);
  const boxY = Math.min(start.y, curY);
  const boxW = Math.abs(curX - start.x);
  const boxH = Math.abs(curY - start.y);
  if (boxW < 10 || boxH < 10) return null;

  const normX = Math.max(0, Math.min(0.99, boxX / rect.width));
  const normY = Math.max(0, Math.min(0.99, boxY / rect.height));
  const normW = Math.max(0.01, Math.min(1 - normX, boxW / rect.width));
  const normH = Math.max(0.01, Math.min(1 - normY, boxH / rect.height));

  return {
    id: `m_${Date.now()}_${nextIndex}`,
    x: normX,
    y: normY,
    w: normW,
    h: normH,
    label: "",
  };
}

export async function createOcclusionCardsRequest(payload: {
  documentId: string;
  unitIndex: number;
  unitLabel: string;
  title: string;
  imageDataUrl: string;
  hideMode: OcclusionHideMode;
  masks: OcclusionMask[];
  locale: "vi" | "en";
}): Promise<number> {
  const res = await fetch("/api/flashcards", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "create-occlusion",
      ...payload,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Failed to create Image Occlusion cards");
  }
  return Array.isArray(data.flashcards)
    ? data.flashcards.length
    : payload.masks.length;
}

export function OcclusionModalHeader({
  title,
  onClose,
}: {
  title: string;
  onClose: () => void;
}) {
  return (
    <div
      className="flex items-center justify-between gap-3 border-b px-4 py-3"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Layers className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
        <h2 className="text-sm font-bold truncate">{title}</h2>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="rounded-lg p-1 cursor-pointer hover:opacity-80"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function OcclusionControlsRow({
  title,
  titlePlaceholder,
  hideMode,
  hideAllLabel,
  hideOneLabel,
  canUndo,
  undoTitle,
  onTitleChange,
  onHideModeChange,
  onUndo,
}: {
  title: string;
  titlePlaceholder: string;
  hideMode: OcclusionHideMode;
  hideAllLabel: string;
  hideOneLabel: string;
  canUndo: boolean;
  undoTitle: string;
  onTitleChange: (v: string) => void;
  onHideModeChange: (v: OcclusionHideMode) => void;
  onUndo: () => void;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <input
        value={title}
        onChange={(e) => onTitleChange(e.target.value)}
        placeholder={titlePlaceholder}
        className="rounded-lg border px-3 py-1.5 text-xs outline-none"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      />

      <div className="flex items-center gap-2 text-xs">
        <select
          value={hideMode}
          onChange={(e) =>
            onHideModeChange(e.target.value as OcclusionHideMode)
          }
          className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <option value="hide_all_guess_one">{hideAllLabel}</option>
          <option value="hide_one_guess_one">{hideOneLabel}</option>
        </select>

        <button
          type="button"
          disabled={!canUndo}
          onClick={onUndo}
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer disabled:opacity-40"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
          title={undoTitle}
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function OcclusionEmptyDropzone({
  dropHint,
  pickImageLabel,
  fileInputRef,
  onFilePick,
}: {
  dropHint: string;
  pickImageLabel: string;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onFilePick: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <div
      className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed py-14 px-6 text-center space-y-3"
      style={{
        borderColor: "var(--border-strong)",
        backgroundColor: "var(--bg-secondary)",
      }}
    >
      <ImagePlus className="h-9 w-9" style={{ color: "var(--accent)" }} />
      <p className="text-xs max-w-md" style={{ color: "var(--text-secondary)" }}>
        {dropHint}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          <ImagePlus className="h-3.5 w-3.5" />
          <span>{pickImageLabel}</span>
        </button>
        <span
          className="inline-flex items-center gap-1 text-[11px]"
          style={{ color: "var(--text-muted)" }}
        >
          <Clipboard className="h-3.5 w-3.5" />
          <span>Ctrl+V</span>
        </span>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={onFilePick}
      />
    </div>
  );
}

export function OcclusionModalFooter({
  maskCount,
  hasImage,
  saving,
  locale,
  cancelLabel,
  onClose,
  onSave,
}: {
  maskCount: number;
  hasImage: boolean;
  saving: boolean;
  locale: "vi" | "en";
  cancelLabel: string;
  onClose: () => void;
  onSave: () => void;
}) {
  return (
    <div
      className="flex items-center justify-between gap-3 border-t px-4 py-3 text-xs"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <span style={{ color: "var(--text-muted)" }}>
        {maskCount > 0
          ? locale === "vi"
            ? `Sẽ tạo ${maskCount} thẻ FSRS độc lập (tự nhóm Sibling).`
            : `Will generate ${maskCount} independent FSRS cards (auto-grouped as siblings).`
          : ""}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl border px-3.5 py-2 font-medium cursor-pointer"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          disabled={!hasImage || maskCount === 0 || saving}
          onClick={onSave}
          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-semibold cursor-pointer disabled:opacity-40"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <span>
            {locale === "vi"
              ? `Tạo ${maskCount} thẻ FSRS`
              : `Create ${maskCount} FSRS Card(s)`}
          </span>
        </button>
      </div>
    </div>
  );
}
