"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { changeDraft, initialHistory, stepDraft, type DraftHistory } from "../draft-history";
import type { VersionedStudioArtifact } from "../schemas";

type Drafts = Map<string, DraftHistory>;

// Owned by one chat session. Switching between drawer, pinned and split can
// remount the shell, but editing should never rerender the entire chat.
export function createDraftStore() {
  let drafts: Drafts = new Map();
  const listeners = new Set<() => void>();
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    read: () => drafts,
    update(change: (prev: Drafts) => Drafts) {
      drafts = change(drafts);
      listeners.forEach(listener => listener());
    },
  };
}

export function useArtifactDrafts(active: VersionedStudioArtifact | null, shared?: ReturnType<typeof createDraftStore>) {
  const [local] = useState(createDraftStore);
  const { subscribe, read, update: setDrafts } = shared ?? local;
  const drafts = useSyncExternalStore(subscribe, read, read);
  const field = useRef<Element | null>(null);
  const group = useRef(0);
  const id = active?.id;
  const source = active?.code ?? "";
  const locked = active?.isStreaming;
  const draft = id ? drafts.get(id) : undefined;
  const current = draft?.original === source && !locked ? draft : initialHistory(source);
  const dirtyIds = new Set([...drafts].filter(([, d]) => d.original !== d.code).map(([key]) => key));
  const dirty = dirtyIds.size > 0;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const edit = useCallback((code: string) => {
    if (!id || locked) return;
    const target = document.activeElement;
    if (field.current !== target) {
      field.current = target;
      group.current++;
    }
    const batch = target?.matches("input,textarea,[contenteditable=true]") ? String(group.current) : undefined;
    const now = Date.now();
    setDrafts(prev => {
      const entry = prev.get(id);
      const base = entry?.original === source ? entry : initialHistory(source);
      return new Map(prev).set(id, changeDraft(base, code, batch, now));
    });
  }, [id, source, locked, setDrafts]);

  function move(backwards: boolean) {
    if (!id || locked) return;
    setDrafts(prev => {
      const entry = prev.get(id);
      return entry && entry.original === source ? new Map(prev).set(id, stepDraft(entry, backwards)) : prev;
    });
  }

  function clear(savedCode?: string) {
    if (!id) return;
    setDrafts(prev => {
      if (savedCode !== undefined && prev.get(id)?.code !== savedCode) return prev;
      const next = new Map(prev);
      next.delete(id);
      return next;
    });
  }

  return { current, edit, move, clear, dirtyIds };
}
