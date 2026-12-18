"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Clipboard,
  ImagePlus,
  Layers,
  Loader2,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { OcclusionHideMode, OcclusionMask } from "@/contracts";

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

const MAX_OCCLUSION_MASKS = 25;

interface DragRect {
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
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === "string") {
              setImageDataUrl(reader.result);
              setMasks([]);
              setErrorMsg(null);
            }
          };
          reader.readAsDataURL(file);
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

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImageDataUrl(reader.result);
        setMasks([]);
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stageRef.current) return;
    e.preventDefault();
    if (masks.length >= MAX_OCCLUSION_MASKS) {
      setErrorMsg(
        locale === "vi"
          ? `Tối đa ${MAX_OCCLUSION_MASKS} vùng che cho mỗi ảnh.`
          : `Maximum ${MAX_OCCLUSION_MASKS} masks per image.`
      );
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

    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const curX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const curY = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    const boxX = Math.min(start.x, curX);
    const boxY = Math.min(start.y, curY);
    const boxW = Math.abs(curX - start.x);
    const boxH = Math.abs(curY - start.y);
    if (boxW < 10 || boxH < 10) return;

    if (masks.length >= MAX_OCCLUSION_MASKS) {
      setErrorMsg(
        locale === "vi"
          ? `Tối đa ${MAX_OCCLUSION_MASKS} vùng che cho mỗi ảnh.`
          : `Maximum ${MAX_OCCLUSION_MASKS} masks per image.`
      );
      return;
    }

    const normX = Math.max(0, Math.min(0.99, boxX / rect.width));
    const normY = Math.max(0, Math.min(0.99, boxY / rect.height));
    const normW = Math.max(0.01, Math.min(1 - normX, boxW / rect.width));
    const normH = Math.max(0.01, Math.min(1 - normY, boxH / rect.height));

    setMasks((prev) => {
      if (prev.length >= MAX_OCCLUSION_MASKS) return prev;
      const nextMask: OcclusionMask = {
        id: `m_${Date.now()}_${prev.length + 1}`,
        x: normX,
        y: normY,
        w: normW,
        h: normH,
        label: "",
      };
      return [...prev, nextMask];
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
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create-occlusion",
          documentId,
          unitIndex,
          unitLabel,
          title: title.trim(),
          imageDataUrl,
          hideMode,
          masks,
          locale,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to create Image Occlusion cards");
      }
      onCreated?.(Array.isArray(data.flashcards) ? data.flashcards.length : masks.length);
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
        {/* Header */}
        <div
          className="flex items-center justify-between gap-3 border-b px-4 py-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Layers className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
            <h2 className="text-sm font-bold truncate">
              {t("occlusionEditorTitle")} · {unitLabel}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 cursor-pointer hover:opacity-80"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("occlusionTitlePlaceholder")}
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
                  setHideMode(e.target.value as OcclusionHideMode)
                }
                className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <option value="hide_all_guess_one">
                  {t("occlusionHideAllGuessOne")}
                </option>
                <option value="hide_one_guess_one">
                  {t("occlusionHideOneGuessOne")}
                </option>
              </select>

              <button
                type="button"
                disabled={masks.length === 0}
                onClick={() => setMasks((prev) => prev.slice(0, -1))}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer disabled:opacity-40"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
                title={locale === "vi" ? "Hoàn tác hộp vừa vẽ" : "Undo last box"}
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {!imageDataUrl ? (
            <div
              className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed py-14 px-6 text-center space-y-3"
              style={{
                borderColor: "var(--border-strong)",
                backgroundColor: "var(--bg-secondary)",
              }}
            >
              <ImagePlus
                className="h-9 w-9"
                style={{ color: "var(--accent)" }}
              />
              <p className="text-xs max-w-md" style={{ color: "var(--text-secondary)" }}>
                {t("occlusionDropHint")}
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
                  <span>{t("occlusionPickImage")}</span>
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
                onChange={handleFilePick}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
              {/* Interactive Drawing Canvas */}
              <div className="lg:col-span-2 space-y-2">
                <p
                  className="text-[11px]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {t("occlusionDragInstruction")}
                </p>
                <div className="flex justify-center rounded-xl border p-2 overflow-auto" style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-secondary)" }}>
                  <div
                    ref={stageRef}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerCancel}
                    className="relative inline-block cursor-crosshair select-none touch-none"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imageDataUrl}
                      alt="Occlusion source"
                      draggable={false}
                      className="block max-h-[52vh] w-auto max-w-full object-contain rounded"
                    />

                    {masks.map((m, idx) => (
                      <div
                        key={m.id}
                        className="pointer-events-none absolute flex items-center justify-center rounded-[3px] border-2 border-white"
                        style={{
                          left: `${m.x * 100}%`,
                          top: `${m.y * 100}%`,
                          width: `${m.w * 100}%`,
                          height: `${m.h * 100}%`,
                          backgroundColor: "rgba(234, 88, 12, 0.85)",
                        }}
                      >
                        <span className="text-[11px] font-bold text-white">
                          {idx + 1}
                        </span>
                      </div>
                    ))}

                    {dragRect && dragRect.w > 2 && dragRect.h > 2 && (
                      <div
                        className="pointer-events-none absolute rounded-[3px] border-2 border-dashed"
                        style={{
                          left: `${dragRect.x}px`,
                          top: `${dragRect.y}px`,
                          width: `${dragRect.w}px`,
                          height: `${dragRect.h}px`,
                          borderColor: "var(--accent)",
                          backgroundColor: "rgba(37, 99, 235, 0.2)",
                        }}
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Mask Labels List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>
                    {t("occlusionBoxesLabel")} ({masks.length}/{MAX_OCCLUSION_MASKS})
                  </span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-[11px] underline cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    {locale === "vi" ? "Đổi ảnh" : "Change image"}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={handleFilePick}
                  />
                </div>

                {masks.length === 0 ? (
                  <p
                    className="rounded-xl border p-3 text-xs"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    {locale === "vi"
                      ? "Chưa có vùng che nào. Kéo chuột trực tiếp lên các nhãn trên hình để tạo."
                      : "No masks yet. Drag over labels on the image to create occlusion cards."}
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-[45vh] overflow-y-auto pr-1">
                    {masks.map((m, idx) => (
                      <div
                        key={m.id}
                        className="flex items-center gap-1.5 rounded-lg border px-2 py-1.5"
                        style={{
                          backgroundColor: "var(--bg-primary)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <span
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-bold text-white"
                          style={{ backgroundColor: "rgba(234, 88, 12, 0.9)" }}
                        >
                          {idx + 1}
                        </span>
                        <input
                          value={m.label || ""}
                          onChange={(e) =>
                            setMasks((prev) =>
                              prev.map((x) =>
                                x.id === m.id
                                  ? { ...x, label: e.target.value }
                                  : x
                              )
                            )
                          }
                          placeholder={
                            locale === "vi"
                              ? `Nhãn đáp án #${idx + 1} (tùy chọn)`
                              : `Answer label #${idx + 1} (optional)`
                          }
                          className="flex-1 min-w-0 bg-transparent text-xs outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setMasks((prev) => prev.filter((x) => x.id !== m.id))
                          }
                          className="p-0.5 cursor-pointer"
                          style={{ color: "var(--danger)" }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-between gap-3 border-t px-4 py-3 text-xs"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <span style={{ color: "var(--text-muted)" }}>
            {masks.length > 0
              ? locale === "vi"
                ? `Sẽ tạo ${masks.length} thẻ FSRS độc lập (tự nhóm Sibling).`
                : `Will generate ${masks.length} independent FSRS cards (auto-grouped as siblings).`
              : ""}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border px-3.5 py-2 font-medium cursor-pointer"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {t("cancel")}
            </button>
            <button
              type="button"
              disabled={!imageDataUrl || masks.length === 0 || saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-semibold cursor-pointer disabled:opacity-40"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                {locale === "vi"
                  ? `Tạo ${masks.length} thẻ FSRS`
                  : `Create ${masks.length} FSRS Card(s)`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
