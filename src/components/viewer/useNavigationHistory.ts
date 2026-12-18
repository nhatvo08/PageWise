"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface NavigationHistoryEntry {
  unitIndex: number;
  snippet?: string;
  highlightId?: string;
}

export interface NavigationHistoryState {
  entries: NavigationHistoryEntry[];
  cursor: number; // -1 when empty
}

const MAX_HISTORY_ENTRIES = 50;

export function createHistoryState(): NavigationHistoryState {
  return { entries: [], cursor: -1 };
}

/**
 * Records an intentional jump from `fromUnit` to `target`.
 * Drops any forward branch after the current cursor and deduplicates no-op jumps.
 */
export function pushHistoryJump(
  state: NavigationHistoryState,
  fromUnit: number,
  target: NavigationHistoryEntry
): NavigationHistoryState {
  if (fromUnit === target.unitIndex && !target.highlightId && !target.snippet) {
    return state;
  }

  let base =
    state.cursor >= 0 ? state.entries.slice(0, state.cursor + 1) : [];

  // Ensure the departure point is recorded before pushing the destination
  const last = base[base.length - 1];
  if (!last || last.unitIndex !== fromUnit) {
    base = [...base, { unitIndex: fromUnit }];
  }

  // Avoid consecutive identical unit entries unless targeting a distinct highlight/snippet
  const updatedLast = base[base.length - 1];
  if (
    updatedLast &&
    updatedLast.unitIndex === target.unitIndex &&
    updatedLast.highlightId === target.highlightId &&
    updatedLast.snippet === target.snippet
  ) {
    return { entries: base, cursor: base.length - 1 };
  }

  let next = [...base, target];
  if (next.length > MAX_HISTORY_ENTRIES) {
    next = next.slice(next.length - MAX_HISTORY_ENTRIES);
  }

  return { entries: next, cursor: next.length - 1 };
}

export function stepHistoryBack(
  state: NavigationHistoryState
): { next: NavigationHistoryState; target: NavigationHistoryEntry | null } {
  if (state.cursor <= 0) {
    return { next: state, target: null };
  }
  const nextCursor = state.cursor - 1;
  return {
    next: { entries: state.entries, cursor: nextCursor },
    target: state.entries[nextCursor] ?? null,
  };
}

export function stepHistoryForward(
  state: NavigationHistoryState
): { next: NavigationHistoryState; target: NavigationHistoryEntry | null } {
  if (state.cursor < 0 || state.cursor >= state.entries.length - 1) {
    return { next: state, target: null };
  }
  const nextCursor = state.cursor + 1;
  return {
    next: { entries: state.entries, cursor: nextCursor },
    target: state.entries[nextCursor] ?? null,
  };
}

export function useNavigationHistory(documentId: string) {
  const [state, setState] = useState<NavigationHistoryState>(createHistoryState);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const fresh = createHistoryState();
    stateRef.current = fresh;
    setState(fresh);
  }, [documentId]);

  const recordJump = useCallback(
    (fromUnit: number, target: NavigationHistoryEntry) => {
      const next = pushHistoryJump(stateRef.current, fromUnit, target);
      if (next === stateRef.current) return;
      stateRef.current = next;
      setState(next);
    },
    []
  );

  const goBack = useCallback((): NavigationHistoryEntry | null => {
    const { next, target } = stepHistoryBack(stateRef.current);
    if (!target) return null;
    stateRef.current = next;
    setState(next);
    return target;
  }, []);

  const goForward = useCallback((): NavigationHistoryEntry | null => {
    const { next, target } = stepHistoryForward(stateRef.current);
    if (!target) return null;
    stateRef.current = next;
    setState(next);
    return target;
  }, []);

  const canGoBack = state.cursor > 0;
  const canGoForward =
    state.cursor >= 0 && state.cursor < state.entries.length - 1;
  const backTarget = canGoBack ? state.entries[state.cursor - 1] : null;
  const forwardTarget = canGoForward ? state.entries[state.cursor + 1] : null;

  return {
    canGoBack,
    canGoForward,
    backTarget,
    forwardTarget,
    recordJump,
    goBack,
    goForward,
  };
}
