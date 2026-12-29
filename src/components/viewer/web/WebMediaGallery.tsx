"use client";

import React, { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  GalleryHorizontalEnd,
  Images,
  LayoutGrid,
  List,
} from "lucide-react";
import type { WebMediaItem } from "@/core";
import { useApp } from "@/components/providers/AppProvider";

export type GalleryViewMode = "grid" | "carousel" | "list";

interface WebMediaGalleryProps {
  images: WebMediaItem[];
  onOpenLightbox: (images: WebMediaItem[], index: number) => void;
}

function GridTile({
  item,
  index,
  extraCount,
  className,
  onClick,
}: {
  item: WebMediaItem;
  index: number;
  extraCount?: number;
  className?: string;
  onClick: () => void;
}) {
  const [broken, setBroken] = useState(false);
  if (broken) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group/tile relative block w-full cursor-zoom-in overflow-hidden rounded-xl border border-border-subtle bg-bg-secondary text-left transition-colors hover:border-accent ${className || ""}`}
    >
      <img
        src={item.src}
        alt={item.alt || item.caption || `Image ${index + 1}`}
        loading="lazy"
        onError={() => setBroken(true)}
        className="h-full w-full object-cover transition-transform duration-200 group-hover/tile:scale-[1.02]"
      />
      {extraCount && extraCount > 0 ? (
        <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-2xl font-bold text-white backdrop-blur-[1px]">
          +{extraCount}
        </span>
      ) : null}
    </button>
  );
}

export const WebMediaGallery = React.memo(function WebMediaGallery({
  images,
  onOpenLightbox,
}: WebMediaGalleryProps) {
  const { t } = useApp();
  const [mode, setMode] = useState<GalleryViewMode>("grid");
  const [slide, setSlide] = useState(0);

  if (images.length === 0) return null;

  if (images.length === 1) {
    const first = images[0];
    return (
      <figure className="mt-3 overflow-hidden rounded-xl border border-border-subtle bg-bg-secondary/40 font-sans">
        <button
          type="button"
          onClick={() => onOpenLightbox(images, 0)}
          className="block w-full cursor-zoom-in overflow-hidden text-center"
        >
          <img
            src={first.src}
            alt={first.alt || first.caption || "Media"}
            loading="lazy"
            className="mx-auto max-h-[540px] w-full object-contain"
          />
        </button>
        {first.caption && (
          <figcaption className="border-t border-border-subtle px-3 py-2 text-xs text-text-secondary">
            {first.caption}
          </figcaption>
        )}
      </figure>
    );
  }

  const safeSlide = Math.min(Math.max(0, slide), images.length - 1);
  const current = images[safeSlide];

  return (
    <div className="mt-3 space-y-2.5 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-medium text-text-secondary">
          <Images className="h-3.5 w-3.5 text-accent" />
          <span>
            {images.length} {t("webPhotosCount")}
          </span>
        </span>
        <div
          role="group"
          aria-label="Gallery layout"
          className="inline-flex rounded-lg border border-border-subtle bg-bg-secondary p-0.5"
        >
          {(
            [
              ["grid", LayoutGrid, t("webGalleryGrid")],
              ["carousel", GalleryHorizontalEnd, t("webGalleryCarousel")],
              ["list", List, t("webGalleryList")],
            ] as const
          ).map(([id, Icon, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              aria-pressed={mode === id}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                mode === id
                  ? "bg-bg-elevated text-accent shadow-xs"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              <Icon className="h-3 w-3" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {mode === "grid" && images.length === 2 && (
        <div className="grid grid-cols-2 gap-2">
          {images.map((item, i) => (
            <GridTile
              key={`${item.src}-${i}`}
              item={item}
              index={i}
              className="aspect-[4/3]"
              onClick={() => onOpenLightbox(images, i)}
            />
          ))}
        </div>
      )}

      {mode === "grid" && images.length === 3 && (
        <div className="grid grid-cols-2 gap-2">
          <GridTile
            item={images[0]}
            index={0}
            className="row-span-2 aspect-[3/4] sm:aspect-auto sm:h-full sm:min-h-[280px]"
            onClick={() => onOpenLightbox(images, 0)}
          />
          <GridTile
            item={images[1]}
            index={1}
            className="aspect-[4/3]"
            onClick={() => onOpenLightbox(images, 1)}
          />
          <GridTile
            item={images[2]}
            index={2}
            className="aspect-[4/3]"
            onClick={() => onOpenLightbox(images, 2)}
          />
        </div>
      )}

      {mode === "grid" && images.length === 4 && (
        <div className="grid grid-cols-2 gap-2">
          {images.map((item, i) => (
            <GridTile
              key={`${item.src}-${i}`}
              item={item}
              index={i}
              className="aspect-[4/3]"
              onClick={() => onOpenLightbox(images, i)}
            />
          ))}
        </div>
      )}

      {mode === "grid" && images.length >= 5 && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {images.slice(0, 2).map((item, i) => (
              <GridTile
                key={`${item.src}-top-${i}`}
                item={item}
                index={i}
                className="aspect-[4/3]"
                onClick={() => onOpenLightbox(images, i)}
              />
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {images.slice(2, 5).map((item, idx) => (
              <GridTile
                key={`${item.src}-bot-${idx}`}
                item={item}
                index={idx + 2}
                extraCount={idx === 2 && images.length > 5 ? images.length - 5 : undefined}
                className="aspect-square"
                onClick={() => onOpenLightbox(images, idx + 2)}
              />
            ))}
          </div>
        </div>
      )}

      {mode === "carousel" && current && (
        <div className="space-y-2">
          <div className="relative overflow-hidden rounded-xl border border-border-subtle bg-bg-secondary/60">
            <button
              type="button"
              onClick={() => onOpenLightbox(images, safeSlide)}
              className="block w-full cursor-zoom-in"
            >
              <img
                src={current.src}
                alt={current.alt || current.caption || `Image ${safeSlide + 1}`}
                className="mx-auto max-h-[460px] w-full object-contain"
              />
            </button>
            <button
              type="button"
              aria-label="Previous image"
              onClick={() => setSlide((safeSlide - 1 + images.length) % images.length)}
              className="absolute left-2 top-1/2 -translate-y-1/2 cursor-pointer rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Next image"
              onClick={() => setSlide((safeSlide + 1) % images.length)}
              className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <span className="absolute right-2.5 bottom-2.5 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-medium text-white">
              {safeSlide + 1} / {images.length}
            </span>
          </div>
          {current.caption && (
            <p className="text-xs text-text-secondary">{current.caption}</p>
          )}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {images.map((item, i) => (
              <button
                key={`${item.src}-thumb-${i}`}
                type="button"
                onClick={() => setSlide(i)}
                className={`h-12 w-12 shrink-0 cursor-pointer overflow-hidden rounded-lg border-2 transition-all ${
                  i === safeSlide ? "border-accent opacity-100" : "border-transparent opacity-65 hover:opacity-100"
                }`}
              >
                <img src={item.src} alt="" loading="lazy" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}

      {mode === "list" && (
        <div className="space-y-3">
          {images.map((item, i) => (
            <figure
              key={`${item.src}-list-${i}`}
              className="overflow-hidden rounded-xl border border-border-subtle bg-bg-secondary/40"
            >
              <button
                type="button"
                onClick={() => onOpenLightbox(images, i)}
                className="block w-full cursor-zoom-in"
              >
                <img
                  src={item.src}
                  alt={item.alt || item.caption || `Image ${i + 1}`}
                  loading="lazy"
                  className="mx-auto max-h-[600px] w-full object-contain"
                />
              </button>
              <figcaption className="flex items-center justify-between gap-2 border-t border-border-subtle px-3 py-1.5 text-[11px] text-text-secondary">
                <span className="truncate">{item.caption || item.alt || `#${i + 1}`}</span>
                <span className="shrink-0 font-medium">
                  {i + 1} / {images.length}
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
});
