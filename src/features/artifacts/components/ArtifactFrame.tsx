"use client";

import { ExpandedPreviewDialog } from "@/components/shared/ExpandedPreviewDialog";
import React, { useCallback, useRef, useState } from "react";
import { AlertTriangle, GripVertical, Loader2, X } from "lucide-react";
import type { ArtifactStudioShellProps } from "./ArtifactStudioShell";

export function ArtifactFileStatus({ locale, loadingFile, inspectError, onClose }: Pick<ArtifactStudioShellProps, "locale" | "loadingFile" | "inspectError" | "onClose">) {
  const isVi = locale === "vi";
  return (
      <div
        className="flex h-full flex-col border-l shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        <div
          className="flex h-12 items-center justify-between border-b px-3.5 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <span className="text-xs font-semibold">
            {loadingFile
              ? isVi
                ? "Đang mở tệp trong Artifact Studio..."
                : "Opening file in Artifact Studio..."
              : isVi
                ? "Không thể mở tệp"
                : "Could not open file"}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 cursor-pointer opacity-80 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          {loadingFile ? (
            <>
              <Loader2
                className="h-7 w-7 animate-spin"
                style={{ color: "var(--accent)" }}
              />
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                {isVi
                  ? "Đang phân tích và tải nội dung tệp..."
                  : "Inspecting and loading file content..."}
              </p>
            </>
          ) : (
            <>
              <AlertTriangle
                className="h-7 w-7"
                style={{ color: "var(--danger)" }}
              />
              <p className="text-xs max-w-sm" style={{ color: "var(--danger)" }}>
                {inspectError}
              </p>
            </>
          )}
        </div>
      </div>
    );

}

export function ArtifactFrame({ mode, locale, fullscreen, onExitFullscreen, onClose, children: panel }: React.PropsWithChildren<Pick<ArtifactStudioShellProps, "mode" | "locale" | "onClose"> & { fullscreen: boolean; onExitFullscreen: () => void }>) {
  const isVi = locale === "vi";
  const [drawerWidthPx, setDrawerWidthPx] = useState<number | null>(null);
  const resizingRef = useRef(false);
  const handleStartDrawerResize = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      e.preventDefault();
      resizingRef.current = true;
      let rafId = 0;
      let latestClientX = e.clientX;
      const onMove = (ev: MouseEvent) => {
        if (!resizingRef.current) return;
        latestClientX = ev.clientX;
        if (rafId) return;
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          if (!resizingRef.current) return;
          const maxW = Math.max(520, window.innerWidth - 48);
          const nextW = Math.min(maxW, Math.max(460, window.innerWidth - latestClientX));
          setDrawerWidthPx(nextW);
        });
      };
      const onUp = () => {
        resizingRef.current = false;
        if (rafId) cancelAnimationFrame(rafId);
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    },
    []
  );


  if (fullscreen) {
    return (
      <ExpandedPreviewDialog label="Artifact Studio" onDismiss={onExitFullscreen}>
        {panel}
      </ExpandedPreviewDialog>
    );
  }

  if (mode === "inline") {
    return <div className="h-full w-full min-w-0 overflow-hidden">{panel}</div>;
  }

  if (mode === "pinned") {
    return (
      <div className="h-full w-[560px] xl:w-[640px] max-w-[52vw] shrink-0">
        {panel}
      </div>
    );
  }

  if (mode === "drawer") {
    return (
      <div
        className="fixed inset-0 z-50 flex justify-end bg-black/35"
        onClick={onClose}
      >
        <div
          className="relative flex h-full shadow-2xl"
          style={{
            width: drawerWidthPx
              ? `${drawerWidthPx}px`
              : "clamp(640px, 72vw, 1280px)",
            maxWidth: "98vw",
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Draggable left resize handle */}
          <div
            onMouseDown={handleStartDrawerResize}
            className="hidden sm:flex w-2.5 -ml-1 cursor-col-resize items-center justify-center group z-10 select-none"
            title={isVi ? "Kéo để đổi chiều rộng" : "Drag to resize"}
          >
            <div
              className="flex h-12 w-2 items-center justify-center rounded-full transition-colors group-hover:bg-[var(--accent)]"
              style={{ backgroundColor: "var(--border-strong)" }}
            >
              <GripVertical className="h-3 w-3 text-white/80" />
            </div>
          </div>
          <div className="flex-1 min-w-0 h-full overflow-hidden">{panel}</div>
        </div>
      </div>
    );
  }

  return panel;
}
