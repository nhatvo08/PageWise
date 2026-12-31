"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type PopoverInteractionSource = "keyboard" | "pointer";

/**
 * Clamps an active index safely into `[0, count - 1]` (or `0` when empty).
 */
export function clampPopoverIndex(index: number, count: number): number {
  if (count <= 0) return 0;
  if (!Number.isFinite(index) || index < 0) return 0;
  if (index >= count) return count - 1;
  return Math.floor(index);
}

/**
 * Computes the next active index for keyboard navigation keys with wrap-around
 * for ArrowUp / ArrowDown and direct jump for Home / End.
 */
export function computeNextPopoverIndex(
  current: number,
  count: number,
  key: "ArrowDown" | "ArrowUp" | "Home" | "End"
): number {
  if (count <= 0) return 0;
  const safe = clampPopoverIndex(current, count);
  switch (key) {
    case "ArrowDown":
      return (safe + 1) % count;
    case "ArrowUp":
      return (safe - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
  }
}

export interface UsePopoverKeyboardNavOptions {
  isOpen: boolean;
  itemCount: number;
  resetKey?: string | number | null;
  onSelectIndex: (index: number) => void;
  onClose: () => void;
  /** Milliseconds to ignore pointer-move hover events after keyboard nav to prevent scroll jitter. */
  hoverLockMs?: number;
}

export interface PopoverKeyboardNavController {
  activeIndex: number;
  interactionSource: PopoverInteractionSource;
  setActiveIndex: (index: number) => void;
  handleKeyDown: (e: React.KeyboardEvent) => boolean;
  onItemPointerMove: (index: number) => void;
  reset: () => void;
}

export function usePopoverKeyboardNav({
  isOpen,
  itemCount,
  resetKey,
  onSelectIndex,
  onClose,
  hoverLockMs = 150,
}: UsePopoverKeyboardNavOptions): PopoverKeyboardNavController {
  const [rawIndex, setRawIndex] = useState(0);
  const [interactionSource, setInteractionSource] =
    useState<PopoverInteractionSource>("keyboard");
  const keyboardLockUntilRef = useRef(0);

  // Reset to top whenever the filter query or open state resets
  useEffect(() => {
    setRawIndex(0);
    setInteractionSource("keyboard");
  }, [resetKey, isOpen]);

  // Clamp immediately when item list shrinks
  const activeIndex = clampPopoverIndex(rawIndex, itemCount);
  useEffect(() => {
    if (rawIndex !== activeIndex) {
      setRawIndex(activeIndex);
    }
  }, [activeIndex, rawIndex]);

  const setActiveIndex = useCallback(
    (index: number) => {
      setRawIndex(clampPopoverIndex(index, itemCount));
    },
    [itemCount]
  );

  const reset = useCallback(() => {
    setRawIndex(0);
    setInteractionSource("keyboard");
  }, []);

  const onItemPointerMove = useCallback(
    (index: number) => {
      if (Date.now() < keyboardLockUntilRef.current) return;
      const clamped = clampPopoverIndex(index, itemCount);
      setInteractionSource("pointer");
      setRawIndex((prev) => (prev === clamped ? prev : clamped));
    },
    [itemCount]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent): boolean => {
      if (!isOpen) return false;
      if (e.nativeEvent.isComposing) return false;

      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return true;
      }

      if (itemCount <= 0) return false;

      if (
        e.key === "ArrowDown" ||
        e.key === "ArrowUp" ||
        e.key === "Home" ||
        e.key === "End"
      ) {
        e.preventDefault();
        keyboardLockUntilRef.current = Date.now() + hoverLockMs;
        setInteractionSource("keyboard");
        const key = e.key;
        setRawIndex((prev) => computeNextPopoverIndex(prev, itemCount, key));
        return true;
      }

      if (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey)) {
        e.preventDefault();
        onSelectIndex(clampPopoverIndex(activeIndex, itemCount));
        return true;
      }

      return false;
    },
    [activeIndex, hoverLockMs, isOpen, itemCount, onClose, onSelectIndex]
  );

  return {
    activeIndex,
    interactionSource,
    setActiveIndex,
    handleKeyDown,
    onItemPointerMove,
    reset,
  };
}
