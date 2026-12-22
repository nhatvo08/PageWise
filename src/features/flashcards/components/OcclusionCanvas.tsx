"use client";

import React from "react";
import { Trash2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { OcclusionMask } from "@/contracts";
import type { DragRect } from "./ImageOcclusionEditorModal";

export const MAX_OCCLUSION_MASKS = 25;

interface OcclusionCanvasProps {
  t: ReturnType<typeof useApp>["t"];
  stageRef: React.RefObject<HTMLDivElement | null>;
  handlePointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
  handlePointerMove: (e: React.PointerEvent<HTMLDivElement>) => void;
  handlePointerUp: (e: React.PointerEvent<HTMLDivElement>) => void;
  handlePointerCancel: (e: React.PointerEvent<HTMLDivElement>) => void;
  imageDataUrl: string;
  masks: OcclusionMask[];
  dragRect: DragRect | null;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  locale: "vi" | "en";
  handleFilePick: (e: React.ChangeEvent<HTMLInputElement>) => void;
  setMasks: React.Dispatch<React.SetStateAction<OcclusionMask[]>>;
}

export function OcclusionCanvas({
  t, stageRef, handlePointerDown, handlePointerMove, handlePointerUp, handlePointerCancel,
  imageDataUrl, masks, dragRect, fileInputRef, locale, handleFilePick, setMasks,
}: OcclusionCanvasProps) {
  return (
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
  );
}
