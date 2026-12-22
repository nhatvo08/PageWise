"use client";

import React, { useEffect, useRef, useState } from "react";
import type { PptxFiles, PresentationData, SlideHandle } from "@wisdomgarden/pptx-renderer";

export interface OriginalDeck {
  presentation: PresentationData;
  renderSlide: typeof import("@wisdomgarden/pptx-renderer").renderSlide;
}

// Render only packaged resources. In particular, a linked video, picture or
// hyperlink in a master must not make the reader contact an external host.
function keepLocalRelationships(files: PptxFiles) {
  const parser = new DOMParser();
  const serializer = new XMLSerializer();
  function localOnly(xml: string) {
    const doc = parser.parseFromString(xml, "application/xml");
    for (const rel of Array.from(doc.getElementsByTagNameNS("*", "Relationship"))) {
      const target = rel.getAttribute("Target")?.trim() ?? "";
      if (rel.getAttribute("TargetMode")?.toLowerCase() === "external" ||
          /^[a-z][\w+.-]*:|^[/\\]{2}/i.test(target)) {
        rel.remove();
      }
    }
    return serializer.serializeToString(doc);
  }
  files.presentationRels = localOnly(files.presentationRels);
  for (const parts of [files.slideRels, files.slideLayoutRels, files.slideMasterRels, files.chartRels]) {
    parts?.forEach((xml, key) => parts.set(key, localOnly(xml)));
  }
}

async function openDeck(id: string, count: number, signal: AbortSignal): Promise<OriginalDeck> {
  const [engine, response] = await Promise.all([
    import("@wisdomgarden/pptx-renderer/browser"),
    fetch(`/api/documents/${encodeURIComponent(id)}/file`, { signal }),
  ]);
  if (!response.ok) throw new Error("PPTX unavailable");
  const files = await engine.parseZipLazyMedia(await response.arrayBuffer(), {
    ...engine.RECOMMENDED_ZIP_LIMITS,
    maxEntries: 6000,
    maxEntryUncompressedBytes: 80 * 1024 * 1024,
    maxTotalUncompressedBytes: 200 * 1024 * 1024,
  });
  signal.throwIfAborted();
  keepLocalRelationships(files);
  const presentation = engine.buildPresentation(files, { lazySlides: true });
  const { width, height, slides } = presentation;
  if (!count || slides.length !== count || ![width, height].every(n => n > 0 && Number.isFinite(n))) {
    throw new Error("PPTX does not match indexed slides");
  }
  return { presentation, renderSlide: engine.renderSlide };
}

// undefined while loading, null when only the indexed text is available.
export function useOriginalDeck(id: string, count: number) {
  const [deck, setDeck] = useState<OriginalDeck | null>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    openDeck(id, count, signal).then(
      result => { if (!signal.aborted) setDeck(result); },
      () => { if (!signal.aborted) setDeck(null); },
    );
    return () => controller.abort();
  }, [id, count]);
  return deck;
}

export const PptxOriginal = React.memo(function PptxOriginal({
  deck, index, label, onFailure,
}: {
  deck: OriginalDeck;
  index: number;
  label: string;
  onFailure: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const { presentation, renderSlide } = deck;
  const { width, height } = presentation;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    // Keep Tailwind resets and reader typography out of PowerPoint's layout.
    const root = el.shadowRoot ?? el.attachShadow({ mode: "open" });
    let handle: SlideHandle | undefined;
    const fit = () => {
      if (handle) handle.element.style.transform = `scale(${el.getBoundingClientRect().width / width})`;
    };
    const resize = new ResizeObserver(fit);
    const release = () => {
      resize.disconnect();
      handle?.dispose();
      handle = undefined;
      root.replaceChildren();
    };
    const mount = () => {
      if (handle) return;
      try {
        handle = renderSlide(presentation, presentation.slides[index], { embeddedFonts: true });
        handle.element.style.transformOrigin = "top left";
        root.replaceChildren(handle.element);
        fit();
        resize.observe(el);
      } catch {
        release();
        onFailure();
      }
    };
    // Section navigation grows the list as the user scrolls. Keep chart
    // instances, blob URLs and font handles only for nearby slides.
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) mount();
      else release();
    }, { rootMargin: "600px 0px" });
    observer.observe(el);
    return () => {
      observer.disconnect();
      release();
    };
  }, [presentation, renderSlide, index, width, onFailure]);

  return (
    <div
      ref={host}
      role="img"
      aria-label={label}
      data-pw-no-decorate="true"
      className="w-full overflow-hidden bg-white"
      style={{ aspectRatio: `${width} / ${height}`, font: "normal 16px Arial, sans-serif", color: "#000", colorScheme: "light" }}
    />
  );
});
