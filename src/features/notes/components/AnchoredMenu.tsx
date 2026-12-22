"use client";

import { useLayoutEffect, useRef, useState } from "react";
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
export function AnchoredMenu(props: AnchoredMenuProps) {
  if (!props.open || typeof document === "undefined") return null;
  return <OpenMenu {...props} />;
}

function OpenMenu({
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

  const [coords, setCoords] = useState<MenuCoords>({
    top: 0,
    left: 0,
    maxHeight: 360,
    width,
    ready: false,
  });

  useLayoutEffect(() => {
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

      setCoords((prev) => {
        if (prev.ready && prev.top === top && prev.left === left &&
            prev.maxHeight === availableHeight && prev.width === resolvedWidth) return prev;
        return { top, left, maxHeight: availableHeight, width: resolvedWidth, ready: true };
      });
    };

    updatePosition();
    let frame: number | undefined;
    const schedulePosition = () => {
      if (frame !== undefined) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        updatePosition();
      });
    };
    const observer = new ResizeObserver(schedulePosition);
    if (menuRef.current) observer.observe(menuRef.current);
    if (anchorRef.current) observer.observe(anchorRef.current);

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
      const target = e.target;
      if (target instanceof Node && menuRef.current?.contains(target)) return;
      schedulePosition();
    };

    window.addEventListener("resize", schedulePosition);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);

    return () => {
      observer.disconnect();
      if (frame !== undefined) cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedulePosition);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [anchorRef, align, width, offset]);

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
