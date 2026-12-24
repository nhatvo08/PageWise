"use client";

import { useCallback, useRef, useState } from "react";

export function useChatScroll() {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);
  const lastEnd = useRef(0);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const handleScroll = useCallback(() => {
    const view = scrollRef.current;
    if (!view?.clientHeight) return;
    const end = view.scrollHeight - view.clientHeight;
    const distance = end - view.scrollTop;
    // A scroll event queued by a resize can arrive after another reflow but
    // before ResizeObserver. Let the observer sync the new end first.
    if (stickToBottomRef.current && end !== lastEnd.current && distance > 2) return;
    lastEnd.current = end;
    // Allow rounding at fractional zoom without overriding a small manual scroll.
    stickToBottomRef.current = distance <= 2;
    setShowScrollBottom(distance > 32);
  }, []);

  const scrollIfNearBottom = useCallback(() => {
    const view = scrollRef.current;
    if (view?.clientHeight && stickToBottomRef.current) {
      view.scrollTop = view.scrollHeight;
    }
  }, []);

  const scrollToBottom = useCallback(() => {
    stickToBottomRef.current = true;
    setShowScrollBottom(false);
    scrollIfNearBottom();
  }, [scrollIfNearBottom]);

  return { scrollRef, stickToBottomRef, handleScroll, scrollIfNearBottom, scrollToBottom, showScrollBottom };
}
