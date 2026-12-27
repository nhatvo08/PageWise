"use client";

import React, { useEffect } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

interface WebMediaLightboxProps {
  images: string[];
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
  const isOpen = activeIndex !== null && images.length > 0 && activeIndex >= 0 && activeIndex < images.length;

  useEffect(() => {
    if (!isOpen || activeIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft" && images.length > 1) {
        onChangeIndex((activeIndex - 1 + images.length) % images.length);
      } else if (e.key === "ArrowRight" && images.length > 1) {
        onChangeIndex((activeIndex + 1) % images.length);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, activeIndex, images.length, onClose, onChangeIndex]);

  if (!isOpen || activeIndex === null) return null;
  const src = images[activeIndex];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("webCloseLightbox")}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[90vh] max-w-[92vw] flex-col items-center gap-3"
      >
        <div className="flex w-full items-center justify-between gap-4 text-xs text-white/80">
          <span>
            {activeIndex + 1} / {images.length}
          </span>
          <div className="flex items-center gap-2">
            <a
              href={src}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 hover:bg-white/20"
            >
              <ExternalLink className="h-3.5 w-3.5" />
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

        <div className="relative flex items-center justify-center">
          {images.length > 1 && (
            <button
              type="button"
              onClick={() => onChangeIndex((activeIndex - 1 + images.length) % images.length)}
              className="absolute -left-2 z-10 cursor-pointer rounded-full bg-black/60 p-2 text-white hover:bg-black/80 sm:-left-12"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={`Media ${activeIndex + 1}`}
            className="max-h-[80vh] max-w-[88vw] rounded-xl object-contain shadow-2xl"
          />
          {images.length > 1 && (
            <button
              type="button"
              onClick={() => onChangeIndex((activeIndex + 1) % images.length)}
              className="absolute -right-2 z-10 cursor-pointer rounded-full bg-black/60 p-2 text-white hover:bg-black/80 sm:-right-12"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
