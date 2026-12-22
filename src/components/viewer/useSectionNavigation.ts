"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { NavigationRequest } from "./types";
import { scrollAndFlashPassageInUnit } from "./highlight-locator";

type NavigationOptions = {
  containerRef: RefObject<HTMLDivElement | null>;
  pendingScrollRef?: RefObject<unknown>;
  sections: { unitIndex: number }[];
  documentId?: string;
  initialUnit: number;
  navigationRequest: NavigationRequest | null;
  batch: number;
  center?: boolean;
};

export function useSectionNavigation({
  containerRef, pendingScrollRef, sections, documentId, initialUnit, navigationRequest, batch, center,
}: NavigationOptions) {
  const navLockUntilRef = useRef(0);
  const [flashUnit, setFlashUnit] = useState<number | null>(null);
  const [flashHighlightId, setFlashHighlightId] = useState<string | null>(null);
  const [range, setRange] = useState<[number, number]>(() => {
    const index = sections.findIndex(s => s.unitIndex === (navigationRequest?.unitIndex ?? initialUnit));
    const first = Math.max(0, index - 1);
    return [first, Math.min(sections.length, first + batch)];
  });
  const last = useRef<{ doc?: string; request: NavigationRequest | null } | null>(null);

  // Commit the new window and align it before paint. A queued frame from an
  // earlier click must never be able to move a later selection.
  useLayoutEffect(() => {
    const container = containerRef.current;
    const request = navigationRequest;
    if (!container) return;
    if (last.current && last.current.doc === documentId && last.current.request === request) return;
    const resume = !last.current || last.current.doc !== documentId;
    if (!request && (!resume || initialUnit <= 1)) {
      last.current = { doc: documentId, request };
      return;
    }
    const unit = request?.unitIndex ?? initialUnit;
    const index = sections.findIndex(s => s.unitIndex === unit);
    if (index < 0) return;
    if (pendingScrollRef) pendingScrollRef.current = null;
    if (index < range[0] || index >= range[1]) {
      const first = Math.max(0, index - 1);
      setRange([first, Math.min(sections.length, first + batch)]);
      return;
    }
    const el = container.querySelector<HTMLElement>('[data-unit-index="' + unit + '"]');
    if (!el) return;
    const align = () => {
      last.current = { doc: documentId, request };
      navLockUntilRef.current = Date.now() + 100;
      const mark = request?.matchOccurrenceIndex !== undefined
        ? el.querySelector<HTMLElement>('mark[data-search-active="true"]')
        : request?.highlightId
          ? el.querySelector<HTMLElement>('mark[data-hl-id="' + CSS.escape(request.highlightId) + '"]')
          : null;
      if (mark || center) (mark ?? el).scrollIntoView({ behavior: "instant", block: "center" });
      else scrollAndFlashPassageInUnit(el, request?.snippet);
      if (request) {
        setFlashUnit(unit);
        setFlashHighlightId(request.highlightId ?? null);
      }
    };
    if (container.clientHeight) return align();
    // A hidden mobile pane has no layout until the user brings it back.
    const observer = new ResizeObserver(() => {
      if (container.clientHeight) {
        observer.disconnect();
        align();
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [batch, center, containerRef, documentId, initialUnit, navigationRequest, pendingScrollRef, range, sections]);

  useEffect(() => {
    if (!navigationRequest) return;
    const flash = setTimeout(() => setFlashUnit(null), 1400);
    const highlight = setTimeout(() => setFlashHighlightId(null), 2600);
    return () => { clearTimeout(flash); clearTimeout(highlight); };
  }, [navigationRequest, flashUnit, flashHighlightId]);

  return { navLockUntilRef, range, setRange, flashUnit, flashHighlightId };
}
