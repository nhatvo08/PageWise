"use client";

import { useCallback, useEffect, useState } from "react";

const LAYOUT_STORAGE_KEY = "pw_quick_ai_card_layout_v1";

export interface FloatingCardLayout {
  x: number;
  y: number;
  width: number;
  height: number;
}

const MIN_W = 340;
const MIN_H = 240;
const DEFAULT_W = 460;
const DEFAULT_H = 480;

function readStoredLayout(): FloatingCardLayout | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<FloatingCardLayout>;
    if (
      typeof p.x === "number" &&
      typeof p.y === "number" &&
      typeof p.width === "number" &&
      typeof p.height === "number" &&
      Number.isFinite(p.x) &&
      Number.isFinite(p.y) &&
      Number.isFinite(p.width) &&
      Number.isFinite(p.height)
    ) {
      return { x: p.x, y: p.y, width: p.width, height: p.height };
    }
    return null;
  } catch {
    return null;
  }
}

function saveStoredLayout(layout: FloatingCardLayout): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // ignore storage errors
  }
}

function clampLayout(layout: FloatingCardLayout): FloatingCardLayout {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const width = Math.max(MIN_W, Math.min(layout.width, Math.max(MIN_W, vw - 24)));
  const height = Math.max(MIN_H, Math.min(layout.height, Math.max(MIN_H, vh - 24)));
  const x = Math.max(12, Math.min(layout.x, Math.max(12, vw - width - 12)));
  const y = Math.max(12, Math.min(layout.y, Math.max(12, vh - 48)));
  return { x, y, width, height };
}

export function useFloatingCardLayout(args: {
  anchorRect: { top: number; left: number; width: number; height: number } | null;
  cascadeIndex?: number;
}) {
  const { anchorRect, cascadeIndex = 0 } = args;

  const [layout, setLayout] = useState<FloatingCardLayout>(() => {
    const stored = readStoredLayout();
    const offset = cascadeIndex * 28;
    if (stored) {
      return clampLayout({
        ...stored,
        x: stored.x + offset,
        y: stored.y + offset,
      });
    }
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const width = Math.min(DEFAULT_W, vw - 32);
    const height = Math.min(DEFAULT_H, vh - 96);
    if (!anchorRect) {
      return clampLayout({
        x: vw - width - 24 - offset,
        y: 72 + offset,
        width,
        height,
      });
    }
    const preferBelow = anchorRect.top + anchorRect.height + 12;
    const y =
      preferBelow + height > vh
        ? Math.max(58, anchorRect.top - height - 12)
        : Math.max(58, preferBelow);
    return clampLayout({
      x: anchorRect.left + anchorRect.width / 2 - width / 2 + offset,
      y: y + offset,
      width,
      height,
    });
  });

  useEffect(() => {
    const onResize = () => {
      setLayout((prev) => clampLayout(prev));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const startDrag = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if ((e.target as HTMLElement | null)?.closest("button, a, input, textarea")) {
        return;
      }
      e.preventDefault();
      const startX = e.clientX;
      const startY = e.clientY;
      const origin = layout;
      let rafId = 0;
      let latestEv: PointerEvent | null = null;

      const onMove = (ev: PointerEvent) => {
        latestEv = ev;
        if (rafId) return;
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          if (!latestEv) return;
          setLayout(
            clampLayout({
              ...origin,
              x: origin.x + (latestEv.clientX - startX),
              y: origin.y + (latestEv.clientY - startY),
            })
          );
        });
      };
      const onUp = (ev: PointerEvent) => {
        if (rafId) cancelAnimationFrame(rafId);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        const next = clampLayout({
          ...origin,
          x: origin.x + (ev.clientX - startX),
          y: origin.y + (ev.clientY - startY),
        });
        setLayout(next);
        saveStoredLayout(next);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [layout]
  );

  const startResize = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const origin = layout;
      let rafId = 0;
      let latestEv: PointerEvent | null = null;

      const onMove = (ev: PointerEvent) => {
        latestEv = ev;
        if (rafId) return;
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          if (!latestEv) return;
          setLayout(
            clampLayout({
              ...origin,
              width: origin.width + (latestEv.clientX - startX),
              height: origin.height + (latestEv.clientY - startY),
            })
          );
        });
      };
      const onUp = (ev: PointerEvent) => {
        if (rafId) cancelAnimationFrame(rafId);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        const next = clampLayout({
          ...origin,
          width: origin.width + (ev.clientX - startX),
          height: origin.height + (ev.clientY - startY),
        });
        setLayout(next);
        saveStoredLayout(next);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [layout]
  );

  return { layout, startDrag, startResize };
}
