"use client";

import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PptxOriginal, type OriginalDeck } from "./PptxOriginal";
import { useApp } from "@/components/providers/AppProvider";
import { StickyNote, Sparkles, Loader2 } from "lucide-react";
import type { VisionCaptureRequest } from "@/features/vision";
import { safeJsonParse } from "@/lib/utils";
import { applyUnitDomDecorations, unwrapManagedMarks } from "./dom-highlights";
import type { HighlightAnchorRect } from "./HighlightPopover";
import type { RenderedSection } from "@/lib/adapters/types";
import type { HighlightItem } from "./types";

interface SlideData {
  title: string;
  bullets: string[];
  images?: Array<{ file: string; alt?: string }>;
}

export const SLIDE_WINDOW = 10;

async function fetchMediaAsDataUrl(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Failed to read image"));
    };
    reader.onerror = () => reject(new Error("Failed to read image"));
    reader.readAsDataURL(blob);
  });
}

const PptxSlideTextBody = React.memo(function PptxSlideTextBody({
  title,
  bullets,
}: {
  title: string;
  bullets: string[];
}) {
  return (
    <>
      <h2 className="text-xl sm:text-2xl font-bold tracking-tight mb-4">
        {title}
      </h2>
      {bullets.length > 0 && (
        <ul className="space-y-2.5 text-[15px] leading-relaxed list-disc pl-5">
          {bullets.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      )}
    </>
  );
});

const PptxSpeakerNotesBody = React.memo(function PptxSpeakerNotesBody({
  notes,
}: {
  notes: string;
}) {
  return <p className="whitespace-pre-wrap leading-relaxed">{notes}</p>;
});

function inspectSlideHighlightClick(
  e: React.MouseEvent<HTMLDivElement>,
  slideHighlights?: HighlightItem[],
  onInspectHighlight?: (item: HighlightItem, rect: HighlightAnchorRect) => void
) {
  if (!onInspectHighlight || !slideHighlights?.length) return;
  const sel = window.getSelection();
  if (sel && !sel.isCollapsed && sel.toString().trim()) return;
  const target = (e.target as HTMLElement | null)?.closest<HTMLElement>(
    "mark[data-hl-id]"
  );
  if (!target) return;
  const hlId = target.getAttribute("data-hl-id");
  const found = slideHighlights.find((h) => h.id === hlId);
  if (!found) return;
  e.stopPropagation();
  const box = target.getBoundingClientRect();
  onInspectHighlight(found, {
    top: box.top,
    left: box.left,
    width: box.width,
    height: box.height,
  });
}

const PptxSlideHeader = React.memo(function PptxSlideHeader({
  unitIndex,
  unitLabel,
  hasOriginal,
  noteCount,
  hlCount,
  pptxNoteLabel,
  onQuickNoteForUnit,
}: {
  unitIndex: number;
  unitLabel: string;
  hasOriginal: boolean;
  noteCount: number;
  hlCount: number;
  pptxNoteLabel: string;
  onQuickNoteForUnit?: (unitIndex: number) => void;
}) {
  return (
    <div
      data-pw-no-decorate="true"
      className={`${hasOriginal ? "px-4 py-2" : "mb-3"} flex items-center justify-between text-[11px] font-mono select-none`}
    >
      <span
        className="rounded-md px-2 py-0.5 font-semibold"
        style={{
          backgroundColor: "var(--accent-soft)",
          color: "var(--accent)",
        }}
      >
        {unitLabel}
      </span>
      <div className="flex items-center gap-2">
        {noteCount > 0 && (
          <span
            className="inline-flex items-center gap-0.5 font-medium"
            style={{ color: "var(--accent)" }}
          >
            <StickyNote className="h-3 w-3" />
            <span>{noteCount}</span>
          </span>
        )}
        {hlCount > 0 && (
          <span style={{ color: "var(--accent)" }}>{hlCount} hl</span>
        )}
        {onQuickNoteForUnit && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onQuickNoteForUnit(unitIndex);
            }}
            className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-sans font-medium cursor-pointer hover:border-[var(--accent)] hover:text-[var(--accent)]"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <StickyNote className="h-2.5 w-2.5" />
            <span>+ {pptxNoteLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
});

const PptxSlideImages = React.memo(function PptxSlideImages({
  documentId,
  unitIndex,
  unitLabel,
  images,
  locale,
  loadingImageKey,
  onAnalyzeImage,
  onSetLoadingImageKey,
}: {
  documentId: string;
  unitIndex: number;
  unitLabel: string;
  images: Array<{ file: string; alt?: string }>;
  locale: "vi" | "en";
  loadingImageKey: string | null;
  onAnalyzeImage?: (capture: VisionCaptureRequest) => void;
  onSetLoadingImageKey: (key: string | null) => void;
}) {
  return (
    <div
      data-pw-no-decorate="true"
      className={`mt-4 grid gap-3 ${
        images.length === 1 ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"
      }`}
    >
      {images.map((img) => {
        const mediaUrl = `/api/documents/${documentId}/media/${encodeURIComponent(img.file)}`;
        const imgKey = `${unitIndex}:${img.file}`;
        const busy = loadingImageKey === imgKey;
        return (
          <div
            key={img.file}
            className="group relative rounded-xl border overflow-hidden"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <img
              src={mediaUrl}
              alt={img.alt || unitLabel}
              loading="lazy"
              className="max-h-72 w-full object-contain"
            />
            {onAnalyzeImage && (
              <button
                type="button"
                disabled={busy}
                onClick={async (e) => {
                  e.stopPropagation();
                  onSetLoadingImageKey(imgKey);
                  try {
                    const dataUrl = await fetchMediaAsDataUrl(mediaUrl);
                    onAnalyzeImage({
                      imageDataUrl: dataUrl,
                      unitIndex,
                      unitLabel,
                    });
                  } catch {
                    // ignore fetch error
                  } finally {
                    onSetLoadingImageKey(null);
                  }
                }}
                className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold shadow-sm cursor-pointer transition-opacity hover:opacity-95 disabled:opacity-60"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                {busy ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Sparkles className="h-3 w-3" />
                )}
                <span>
                  {locale === "vi" ? "Phân tích hình với AI" : "Analyze with AI"}
                </span>
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
});

export const PptxSlideCard = React.memo(function PptxSlideCard({
  documentId,
  sec,
  deck,
  isCurrent,
  isFlashed,
  slideHighlights,
  activeHighlightId,
  searchQuery = "",
  activeSearchIndex = -1,
  noteCount,
  locale,
  loadingImageKey,
  onSelectUnit,
  onQuickNoteForUnit,
  onAnalyzeImage,
  onSetLoadingImageKey,
  onInspectHighlight,
}: {
  documentId: string;
  sec: RenderedSection;
  deck?: OriginalDeck | null;
  isCurrent: boolean;
  isFlashed: boolean;
  slideHighlights?: HighlightItem[];
  activeHighlightId?: string | null;
  searchQuery?: string;
  activeSearchIndex?: number;
  noteCount: number;
  locale: "vi" | "en";
  loadingImageKey: string | null;
  onSelectUnit: (unitIndex: number) => void;
  onQuickNoteForUnit?: (unitIndex: number) => void;
  onAnalyzeImage?: (capture: VisionCaptureRequest) => void;
  onSetLoadingImageKey: (key: string | null) => void;
  onInspectHighlight?: (item: HighlightItem, rect: HighlightAnchorRect) => void;
}) {
  const { t } = useApp();
  const [failed, setFailed] = useState(false);
  const onFailure = useCallback(() => setFailed(true), []);
  const original = failed ? null : deck;
  const textWrapRef = useRef<HTMLDivElement | null>(null);
  const slide = useMemo(
    () =>
      safeJsonParse<SlideData>(sec.content, {
        title: sec.heading,
        bullets: [],
      }),
    [sec.content, sec.heading]
  );

  useLayoutEffect(() => {
    const el = textWrapRef.current;
    if (!el) return;
    applyUnitDomDecorations(el, {
      highlights: slideHighlights,
      activeHighlightId,
      searchQuery,
      activeSearchIndexInUnit: activeSearchIndex,
    });
    return () => {
      unwrapManagedMarks(el);
    };
  }, [
    original,
    sec.content,
    sec.notes,
    slideHighlights,
    activeHighlightId,
    searchQuery,
    activeSearchIndex,
  ]);

  const hlCount = slideHighlights?.length || 0;

  return (
    <div
      data-unit-index={sec.unitIndex}
      data-unit-label={sec.unitLabel}
      onClick={() => onSelectUnit(sec.unitIndex)}
      className={`mx-auto ${original ? "max-w-6xl" : "max-w-3xl"} rounded-2xl border overflow-hidden shadow-xs transition-colors`}
      style={{
        contentVisibility: "auto",
        containIntrinsicSize: "auto 320px",
        backgroundColor: "var(--bg-elevated)",
        borderColor:
          isFlashed || isCurrent ? "var(--accent)" : "var(--border-subtle)",
        boxShadow: isFlashed ? "0 0 0 2px var(--accent)" : undefined,
      }}
    >
      <div
        ref={textWrapRef}
        onClick={(e) =>
          inspectSlideHighlightClick(e, slideHighlights, onInspectHighlight)
        }
      >
        <div className={original ? "" : "p-6 sm:p-8 min-h-[260px]"}>
          <div>
            <PptxSlideHeader
              unitIndex={sec.unitIndex}
              unitLabel={sec.unitLabel}
              hasOriginal={Boolean(original)}
              noteCount={noteCount}
              hlCount={hlCount}
              pptxNoteLabel={t("pptxNote")}
              onQuickNoteForUnit={onQuickNoteForUnit}
            />

            {original ? (
              <PptxOriginal
                deck={original}
                index={sec.unitIndex - 1}
                label={sec.plainText || slide.title}
                onFailure={onFailure}
              />
            ) : (
              <>
                {failed && deck && (
                  <p role="status" className="mb-2 text-xs">
                    {t("pptxFallback")}
                  </p>
                )}
                <PptxSlideTextBody title={slide.title} bullets={slide.bullets} />
              </>
            )}

            {!original &&
              Array.isArray(slide.images) &&
              slide.images.length > 0 && (
                <PptxSlideImages
                  documentId={documentId}
                  unitIndex={sec.unitIndex}
                  unitLabel={sec.unitLabel}
                  images={slide.images}
                  locale={locale}
                  loadingImageKey={loadingImageKey}
                  onAnalyzeImage={onAnalyzeImage}
                  onSetLoadingImageKey={onSetLoadingImageKey}
                />
              )}
          </div>
        </div>

        {sec.notes && (
          <div
            className="border-t px-6 py-3.5 text-xs space-y-1"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <div
              data-pw-no-decorate="true"
              className="flex items-center gap-1.5 font-semibold"
            >
              <StickyNote className="h-3.5 w-3.5" />
              <span>{t("pptxSpeakerNotes")}</span>
            </div>
            <PptxSpeakerNotesBody notes={sec.notes} />
          </div>
        )}
      </div>
    </div>
  );
});
