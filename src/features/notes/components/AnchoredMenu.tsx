"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface AnchoredMenuProps {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  align?: "left" | "right";
  width?: number;
  offset?: number;
  className?: string;
  children: React.ReactNode;
}

interface MenuCoords {
  top: number;
  left: number;
  maxHeight: number;
  width: number;
  ready: boolean;
}

const VIEWPORT_MARGIN = 8;

/**
 * Portal-rendered dropdown menu anchored to a trigger button.
 * Escapes ancestor `overflow-hidden` panels, clamps strictly within viewport
 * bounds (horizontally and vertically), flips above the anchor if needed,
 * and closes on outside click or Escape.
 */
export function AnchoredMenu({
  open,
  anchorRef,
  onClose,
  align = "right",
  width = 248,
  offset = 6,
  className = "",
  children,
}: AnchoredMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState<MenuCoords>({
    top: 0,
    left: 0,
    maxHeight: 360,
    width,
    ready: false,
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setCoords((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }

    const updatePosition = () => {
      const anchor = anchorRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      const resolvedWidth = Math.min(width, Math.max(180, vw - VIEWPORT_MARGIN * 2));
      const measuredHeight = menuRef.current?.scrollHeight ?? 260;

      const spaceBelow = vh - rect.bottom - offset - VIEWPORT_MARGIN;
      const spaceAbove = rect.top - offset - VIEWPORT_MARGIN;
      const openUpward = spaceBelow < Math.min(measuredHeight, 220) && spaceAbove > spaceBelow;

      const availableHeight = Math.max(120, openUpward ? spaceAbove : spaceBelow);
      const effectiveHeight = Math.min(measuredHeight, availableHeight);

      let top = openUpward
        ? Math.max(VIEWPORT_MARGIN, rect.top - offset - effectiveHeight)
        : rect.bottom + offset;

      if (!openUpward && top + effectiveHeight > vh - VIEWPORT_MARGIN) {
        top = Math.max(VIEWPORT_MARGIN, vh - VIEWPORT_MARGIN - effectiveHeight);
      }

      let left = align === "right" ? rect.right - resolvedWidth : rect.left;
      if (left + resolvedWidth > vw - VIEWPORT_MARGIN) {
        left = vw - VIEWPORT_MARGIN - resolvedWidth;
      }
      if (left < VIEWPORT_MARGIN) {
        left = VIEWPORT_MARGIN;
      }

      setCoords({
        top,
        left,
        maxHeight: availableHeight,
        width: resolvedWidth,
        ready: true,
      });
    };

    updatePosition();
    const rafId = requestAnimationFrame(updatePosition);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current();
      }
    };

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      onCloseRef.current();
    };

    const handleScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && menuRef.current?.contains(target)) return;
      updatePosition();
    };

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [open, anchorRef, align, width, offset]);

  if (!open || !mounted) return null;

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      className={`fixed z-[var(--z-popover,60)] overflow-y-auto rounded-xl border p-1.5 shadow-xl space-y-0.5 ${className}`}
      style={{
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        width: `${coords.width}px`,
        maxHeight: `${coords.maxHeight}px`,
        visibility: coords.ready ? "visible" : "hidden",
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
        color: "var(--text-primary)",
      }}
    >
      {children}
    </div>,
    document.body
  );
}
