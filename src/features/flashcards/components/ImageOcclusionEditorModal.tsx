"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { OcclusionHideMode, OcclusionMask } from "@/contracts";
import { MAX_OCCLUSION_MASKS, OcclusionCanvas } from "./OcclusionCanvas";
import {
  buildNormalizedOcclusionMask,
  createOcclusionCardsRequest,
  OcclusionControlsRow,
  OcclusionEmptyDropzone,
  OcclusionModalFooter,
  OcclusionModalHeader,
  readImageFileAsDataUrl,
} from "./ImageOcclusionEditorModalParts";

export interface ImageOcclusionEditorModalProps {
  open: boolean;
  documentId: string;
  unitIndex: number;
  unitLabel: string;
  initialImageDataUrl?: string | null;
  initialTitle?: string;
  onClose: () => void;
  onCreated?: (count: number) => void;
}

export interface DragRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function ImageOcclusionEditorModal({
  open,
  documentId,
  unitIndex,
  unitLabel,
  initialImageDataUrl = null,
  initialTitle = "",
  onClose,
  onCreated,
}: ImageOcclusionEditorModalProps) {
  const { t, locale } = useApp();
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(
    initialImageDataUrl
  );
  const [title, setTitle] = useState(initialTitle);
  const [hideMode, setHideMode] =
    useState<OcclusionHideMode>("hide_all_guess_one");
  const [masks, setMasks] = useState<OcclusionMask[]>([]);
  const [dragRect, setDragRect] = useState<DragRect | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const applyLoadedImage = (dataUrl: string) => {
    setImageDataUrl(dataUrl);
    setMasks([]);
    setErrorMsg(null);
  };

  useEffect(() => {
    if (!open) return;
    setImageDataUrl(initialImageDataUrl || null);
    setTitle(initialTitle || "");
    setMasks([]);
    setDragRect(null);
    setErrorMsg(null);
  }, [open, initialImageDataUrl, initialTitle]);

  // Allow pasting a screenshot directly via Ctrl+V when the modal is open
  useEffect(() => {
    if (!open) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (!file) continue;
          readImageFileAsDataUrl(file, applyLoadedImage);
          break;
        }
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("paste", onPaste);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const maxMasksMsg =
    locale === "vi"
      ? `Tối đa ${MAX_OCCLUSION_MASKS} vùng che cho mỗi ảnh.`
      : `Maximum ${MAX_OCCLUSION_MASKS} masks per image.`;

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    readImageFileAsDataUrl(file, applyLoadedImage);
    e.target.value = "";
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stageRef.current) return;
    e.preventDefault();
    if (masks.length >= MAX_OCCLUSION_MASKS) {
      setErrorMsg(maxMasksMsg);
      return;
    }
    const rect = stageRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    dragStartRef.current = { x, y };
    setDragRect({ x, y, w: 0, h: 0 });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const curX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const curY = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    const start = dragStartRef.current;
    setDragRect({
      x: Math.min(start.x, curX),
      y: Math.min(start.y, curY),
      w: Math.abs(curX - start.x),
      h: Math.abs(curY - start.y),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current || !stageRef.current) return;
    const start = dragStartRef.current;
    dragStartRef.current = null;
    setDragRect(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (masks.length >= MAX_OCCLUSION_MASKS) {
      setErrorMsg(maxMasksMsg);
      return;
    }
    const rect = stageRef.current.getBoundingClientRect();
    setMasks((prev) => {
      if (prev.length >= MAX_OCCLUSION_MASKS) return prev;
      const nextMask = buildNormalizedOcclusionMask(
        start,
        e.clientX,
        e.clientY,
        rect,
        prev.length + 1
      );
      return nextMask ? [...prev, nextMask] : prev;
    });
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartRef.current = null;
    setDragRect(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleSave = async () => {
    if (!imageDataUrl || masks.length === 0 || saving) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const createdCount = await createOcclusionCardsRequest({
        documentId,
        unitIndex,
        unitLabel,
        title: title.trim(),
        imageDataUrl,
        hideMode,
        masks,
        locale,
      });
      onCreated?.(createdCount);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save occlusion cards"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.58)" }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        <OcclusionModalHeader
          title={`${t("occlusionEditorTitle")} · ${unitLabel}`}
          onClose={onClose}
        />

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {errorMsg && (
            <div
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs"
              style={{
                backgroundColor: "var(--danger-soft)",
                color: "var(--danger)",
              }}
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <OcclusionControlsRow
            title={title}
            titlePlaceholder={t("occlusionTitlePlaceholder")}
            hideMode={hideMode}
            hideAllLabel={t("occlusionHideAllGuessOne")}
            hideOneLabel={t("occlusionHideOneGuessOne")}
            canUndo={masks.length > 0}
            undoTitle={locale === "vi" ? "Hoàn tác hộp vừa vẽ" : "Undo last box"}
            onTitleChange={setTitle}
            onHideModeChange={setHideMode}
            onUndo={() => setMasks((prev) => prev.slice(0, -1))}
          />

          {!imageDataUrl ? (
            <OcclusionEmptyDropzone
              dropHint={t("occlusionDropHint")}
              pickImageLabel={t("occlusionPickImage")}
              fileInputRef={fileInputRef}
              onFilePick={handleFilePick}
            />
          ) : (
            <OcclusionCanvas
              t={t}
              stageRef={stageRef}
              handlePointerDown={handlePointerDown}
              handlePointerMove={handlePointerMove}
              handlePointerUp={handlePointerUp}
              handlePointerCancel={handlePointerCancel}
              imageDataUrl={imageDataUrl}
              masks={masks}
              dragRect={dragRect}
              fileInputRef={fileInputRef}
              locale={locale}
              handleFilePick={handleFilePick}
              setMasks={setMasks}
            />
          )}
        </div>

        <OcclusionModalFooter
          maskCount={masks.length}
          hasImage={Boolean(imageDataUrl)}
          saving={saving}
          locale={locale}
          cancelLabel={t("cancel")}
          onClose={onClose}
          onSave={() => void handleSave()}
        />
      </div>
    </div>
  );
}
