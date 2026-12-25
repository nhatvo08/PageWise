"use client";

import { useCallback, useRef, useState } from "react";

export function useOfficeHistory<T>(initial: T, maxDepth = 60) {
  const pastRef = useRef<T[]>([]);
  const futureRef = useRef<T[]>([]);
  const currentRef = useRef<T>(initial);
  const [, setTick] = useState(0);

  const sync = useCallback((value: T) => {
    currentRef.current = value;
  }, []);

  const push = useCallback(
    (previous: T, next: T) => {
      pastRef.current = [...pastRef.current.slice(-(maxDepth - 1)), previous];
      futureRef.current = [];
      currentRef.current = next;
      setTick(t => t + 1);
    },
    [maxDepth]
  );

  const undo = useCallback((): T | null => {
    const prev = pastRef.current.pop();
    if (prev === undefined) return null;
    futureRef.current.push(currentRef.current);
    currentRef.current = prev;
    setTick(t => t + 1);
    return prev;
  }, []);

  const redo = useCallback((): T | null => {
    const next = futureRef.current.pop();
    if (next === undefined) return null;
    pastRef.current.push(currentRef.current);
    currentRef.current = next;
    setTick(t => t + 1);
    return next;
  }, []);

  const reset = useCallback((value: T) => {
    pastRef.current = [];
    futureRef.current = [];
    currentRef.current = value;
    setTick(t => t + 1);
  }, []);

  return {
    canUndo: pastRef.current.length > 0,
    canRedo: futureRef.current.length > 0,
    push,
    undo,
    redo,
    reset,
    sync,
  };
}
