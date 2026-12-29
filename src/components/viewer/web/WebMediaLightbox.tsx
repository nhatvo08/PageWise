"use client";

import React, { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { WebMediaItem } from "@/core";
import { useApp } from "@/components/providers/AppProvider";

interface WebMediaLightboxProps {
  images: Array<string | WebMediaItem>;
  activeIndex: number | null;
  onClose: () => void;
  onChangeIndex: (next: number) => void;
}

export function WebMediaLightbox({
  images,
  activeIndex,
  onClose,
  onChangeIndex,
}: WebMediaLightboxProps) {
  const { t } = useApp();
  const [zoom, setZoom] = useState(1);
  const items: WebMediaItem[] = images.map((img) =>
    typeof img === "string" ? { src: img } : img
  );
  const isOpen =
    activeIndex !== null &&
    items.length > 0 &&
    activeIndex >= 0 &&
    activeIndex < items.length;

  useEffect(() => {
    setZoom(1);
  }, [activeIndex]);

  useEffect(() => {
    if (!isOpen || activeIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft" && items.length > 1) {
        onChangeIndex((activeIndex - 1 + items.length) % items.length);
      } else if (e.key === "ArrowRight" && items.length > 1) {
        onChangeIndex((activeIndex + 1) % items.length);
      } else if (e.key === "+" || e.key === "=") {
        setZoom((z) => Math.min(2.5, Number((z + 0.5).toFixed(2))));
      } else if (e.key === "-") {
        setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(2))));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, activeIndex, items.length, onClose, onChangeIndex]);

  if (!isOpen || activeIndex === null) return null;
  const current = items[activeIndex];
  const src = current.src;
  const openHref = current.originalUrl || src;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("webCloseLightbox")}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[92vh] w-full max-w-5xl flex-col items-center gap-3"
      >
        <div className="flex w-full items-center justify-between gap-4 text-xs text-white/85">
          <span className="font-medium">
            {activeIndex + 1} / {items.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(2))))}
              disabled={zoom <= 1}
              aria-label={t("webZoomOut")}
              className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-white/10 p-1.5 hover:bg-white/20 disabled:opacity-40"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => (z >= 2.5 ? 1 : Number((z + 0.5).toFixed(2))))}
              aria-label={t("webZoomIn")}
              className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-white/10 p-1.5 hover:bg-white/20"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <a
              href={openHref}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("webOpenOriginal")}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 p-1.5 hover:bg-white/20"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("webCloseLightbox")}
              className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-white/10 p-1.5 hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="relative flex max-h-[72vh] w-full items-center justify-center overflow-auto">
          {items.length > 1 && (
            <button
              type="button"
              aria-label="Previous"
              onClick={() => onChangeIndex((activeIndex - 1 + items.length) % items.length)}
              className="fixed left-3 top-1/2 z-10 -translate-y-1/2 cursor-pointer rounded-full bg-black/65 p-2.5 text-white hover:bg-black/85 sm:left-6"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}
          <img
            src={src}
            alt={current.alt || current.caption || `Media ${activeIndex + 1}`}
            onClick={() => setZoom((z) => (z > 1 ? 1 : 1.75))}
            style={{ transform: `scale(${zoom})`, transformOrigin: "center center" }}
            className="max-h-[70vh] max-w-[86vw] cursor-zoom-in rounded-xl object-contain shadow-2xl transition-transform duration-150"
          />
          {items.length > 1 && (
            <button
              type="button"
              aria-label="Next"
              onClick={() => onChangeIndex((activeIndex + 1) % items.length)}
              className="fixed right-3 top-1/2 z-10 -translate-y-1/2 cursor-pointer rounded-full bg-black/65 p-2.5 text-white hover:bg-black/85 sm:right-6"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          )}
        </div>

        {(current.caption || current.alt) && (
          <p className="max-w-2xl text-center text-xs text-white/85">
            {current.caption || current.alt}
          </p>
        )}

        {items.length > 1 && (
          <div className="flex max-w-full gap-1.5 overflow-x-auto pb-1">
            {items.map((item, i) => (
              <button
                key={`${item.src}-lb-${i}`}
                type="button"
                onClick={() => onChangeIndex(i)}
                className={`h-12 w-12 shrink-0 cursor-pointer overflow-hidden rounded-lg border-2 transition-all ${
                  i === activeIndex ? "border-white opacity-100" : "border-transparent opacity-55 hover:opacity-90"
                }`}
              >
                <img src={item.src} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
