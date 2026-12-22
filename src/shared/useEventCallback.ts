"use client";

import { useCallback, useLayoutEffect, useRef } from "react";

// Event handlers keep a stable identity for memoized children while using the
// latest committed state (including the selected session and composer draft).
export function useEventCallback<Args extends unknown[], Result>(
  handler: (...args: Args) => Result
) {
  const latest = useRef(handler);
  useLayoutEffect(() => {
    latest.current = handler;
  }, [handler]);
  return useCallback((...args: Args) => latest.current(...args), []);
}
