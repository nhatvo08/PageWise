"use client";

import { useEffect, useRef } from "react";

interface UseScrollUnitTrackerOptions {
  containerRef: React.RefObject<HTMLDivElement | null>;
  onUnitChange: (unitIndex: number) => void;
  currentUnit?: number;
  lockUntilRef?: React.RefObject<number>;
  enabled?: boolean;
  /** Pass a value that changes when the rendered unit list changes (e.g. "0-8") */
  depsKey?: string | number;
}

/**
 * Tracks the currently active `[data-unit-index]` section/page inside a scrollable viewer
 * using a reading focal line (~28% from viewport top). Unlike IntersectionObserver with a
 * fixed ratio threshold, this works accurately for both very short and very tall sections,
 * scrolling both downwards and upwards.
 */
export function useScrollUnitTracker({
  containerRef,
  onUnitChange,
  currentUnit,
  lockUntilRef,
  enabled = true,
  depsKey,
}: UseScrollUnitTrackerOptions) {
  const onUnitChangeRef = useRef(onUnitChange);
  onUnitChangeRef.current = onUnitChange;
  const lastReportedRef = useRef<number | null>(currentUnit ?? null);

  useEffect(() => {
    if (currentUnit !== undefined) {
      lastReportedRef.current = currentUnit;
    }
  }, [currentUnit]);

  useEffect(() => {
    if (!enabled) return;
    const container = containerRef.current;
    if (!container) return;

    let rafId: number | null = null;

    const detectActiveUnit = () => {
      rafId = null;
      if (lockUntilRef && Date.now() < lockUntilRef.current) return;

      const nodes = container.querySelectorAll<HTMLElement>("[data-unit-index]");
      if (nodes.length === 0) return;

      const cRect = container.getBoundingClientRect();
      if (cRect.height === 0) return;

      const atBottom =
        container.scrollHeight > container.clientHeight + 24 &&
        container.scrollTop + container.clientHeight >=
          container.scrollHeight - 20;

      let activeIdx: number | null = null;

      if (atBottom) {
        const last = nodes[nodes.length - 1];
        const parsed = Number(last.getAttribute("data-unit-index"));
        if (parsed > 0) activeIdx = parsed;
      } else {
        const focalY = cRect.top + Math.min(200, cRect.height * 0.28);
        let candidate: number | null = null;

        for (let i = 0; i < nodes.length; i++) {
          const rect = nodes[i].getBoundingClientRect();
          const idx = Number(nodes[i].getAttribute("data-unit-index"));
          if (!idx) continue;

          if (rect.top <= focalY) {
            candidate = idx;
          } else {
            if (candidate === null) candidate = idx;
            break;
          }
        }
        activeIdx = candidate;
      }

      if (activeIdx !== null && activeIdx !== lastReportedRef.current) {
        lastReportedRef.current = activeIdx;
        onUnitChangeRef.current(activeIdx);
      }
    };

    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(detectActiveUnit);
    };

    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      container.removeEventListener("scroll", handleScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [containerRef, enabled, depsKey, lockUntilRef]);
}
