"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  clearChatDraft,
  migrateChatDraft,
  readChatDraft,
  readTransientDraftImage,
  saveChatDraft,
  saveTransientDraftImage,
  type ChatDraftWorkspaceRef,
} from "../draft-store";
import type { ChatAttachmentItem } from "../types";

export interface RestoredChatDraft {
  text: string;
  attachments: ChatAttachmentItem[];
  workspaceRefs: ChatDraftWorkspaceRef[];
  attachedImage: string | null;
}

export interface UseChatDraftSyncOptions {
  draftKey: string | null;
  text: string;
  attachments?: ChatAttachmentItem[];
  workspaceRefs?: ChatDraftWorkspaceRef[];
  attachedImage?: string | null;
  onRestore: (draft: RestoredChatDraft) => void;
}

const SAVE_DEBOUNCE_MS = 120;

export function readRestoredChatDraft(key: string): RestoredChatDraft {
  const saved = readChatDraft(key);
  return {
    text: saved?.text ?? "",
    attachments: saved?.attachments ?? [],
    workspaceRefs: saved?.workspaceRefs ?? [],
    attachedImage: readTransientDraftImage(key),
  };
}

function isDraftEqual(synced: RestoredChatDraft | null, next: RestoredChatDraft): boolean {
  return Boolean(
    synced &&
      synced.text === next.text &&
      synced.attachedImage === next.attachedImage &&
      synced.attachments.length === next.attachments.length &&
      synced.workspaceRefs.length === next.workspaceRefs.length &&
      JSON.stringify(synced.attachments) === JSON.stringify(next.attachments) &&
      JSON.stringify(synced.workspaceRefs) === JSON.stringify(next.workspaceRefs)
  );
}

function useDraftSyncEffects(args: {
  draftKey: string | null;
  text: string;
  attachments: ChatAttachmentItem[];
  workspaceRefs: ChatDraftWorkspaceRef[];
  attachedImage: string | null;
  hydratedKeyRef: React.RefObject<string | null>;
  dirtyRef: React.RefObject<boolean>;
  syncedRef: React.RefObject<RestoredChatDraft | null>;
  timerRef: React.RefObject<ReturnType<typeof setTimeout> | null>;
  latestRef: React.RefObject<{
    draftKey: string | null;
    text: string;
    attachments: ChatAttachmentItem[];
    workspaceRefs: ChatDraftWorkspaceRef[];
    attachedImage: string | null;
  }>;
  onRestoreRef: React.RefObject<(draft: RestoredChatDraft) => void>;
  cancelTimer: () => void;
  persistSnapshot: (key: string) => void;
  flush: () => void;
}) {
  const {
    draftKey, text, attachments, workspaceRefs, attachedImage, hydratedKeyRef, dirtyRef,
    syncedRef, timerRef, latestRef, onRestoreRef, cancelTimer, persistSnapshot, flush,
  } = args;

  useEffect(() => {
    if (!draftKey || hydratedKeyRef.current !== draftKey) return;
    if (isDraftEqual(syncedRef.current, { text, attachments, workspaceRefs, attachedImage })) {
      return;
    }
    dirtyRef.current = true;
    saveTransientDraftImage(draftKey, attachedImage);
    cancelTimer();
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      if (hydratedKeyRef.current === draftKey) persistSnapshot(draftKey);
    }, SAVE_DEBOUNCE_MS);
    return cancelTimer;
  }, [
    draftKey, text, attachments, workspaceRefs, attachedImage, cancelTimer, persistSnapshot,
    dirtyRef, hydratedKeyRef, syncedRef, timerRef,
  ]);

  useEffect(() => {
    if (!draftKey) {
      cancelTimer();
      hydratedKeyRef.current = null;
      syncedRef.current = null;
      dirtyRef.current = false;
      return;
    }
    if (hydratedKeyRef.current === draftKey) return;
    const prevKey = hydratedKeyRef.current;
    cancelTimer();
    if (dirtyRef.current && prevKey && prevKey !== draftKey) {
      persistSnapshot(prevKey);
    }
    const restored = readRestoredChatDraft(draftKey);
    hydratedKeyRef.current = draftKey;
    syncedRef.current = restored;
    dirtyRef.current = false;
    latestRef.current = {
      draftKey,
      text: restored.text,
      attachments: restored.attachments,
      workspaceRefs: restored.workspaceRefs,
      attachedImage: restored.attachedImage,
    };
    onRestoreRef.current(restored);
  }, [
    draftKey, cancelTimer, persistSnapshot, dirtyRef, hydratedKeyRef, latestRef,
    onRestoreRef, syncedRef,
  ]);

  useEffect(() => {
    const handlePageHide = () => flush();
    if (typeof window !== "undefined") {
      window.addEventListener("pagehide", handlePageHide);
      window.addEventListener("beforeunload", handlePageHide);
    }
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("pagehide", handlePageHide);
        window.removeEventListener("beforeunload", handlePageHide);
      }
      flush();
    };
  }, [flush]);
}

export function useChatDraftSync({
  draftKey,
  text,
  attachments = [],
  workspaceRefs = [],
  attachedImage = null,
  onRestore,
}: UseChatDraftSyncOptions) {
  const hydratedKeyRef = useRef<string | null>(null);
  const dirtyRef = useRef(false);
  const syncedRef = useRef<RestoredChatDraft | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestRef = useRef({
    draftKey,
    text,
    attachments,
    workspaceRefs,
    attachedImage,
  });
  latestRef.current = {
    draftKey,
    text,
    attachments,
    workspaceRefs,
    attachedImage,
  };
  const onRestoreRef = useRef(onRestore);
  onRestoreRef.current = onRestore;

  const cancelTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const persistSnapshot = useCallback((key: string) => {
    const cur = latestRef.current;
    saveChatDraft(key, {
      text: cur.text,
      attachments: cur.attachments,
      workspaceRefs: cur.workspaceRefs,
    });
    saveTransientDraftImage(key, cur.attachedImage);
    syncedRef.current = {
      text: cur.text,
      attachments: cur.attachments,
      workspaceRefs: cur.workspaceRefs,
      attachedImage: cur.attachedImage,
    };
    dirtyRef.current = false;
  }, []);

  const flush = useCallback(() => {
    cancelTimer();
    const hydrated = hydratedKeyRef.current;
    if (!dirtyRef.current || !hydrated || hydrated !== latestRef.current.draftKey) return;
    persistSnapshot(hydrated);
  }, [cancelTimer, persistSnapshot]);

  const prepareForSwitch = useCallback(() => {
    flush();
    hydratedKeyRef.current = null;
    syncedRef.current = null;
    dirtyRef.current = false;
  }, [flush]);

  const restoreForKey = useCallback(
    (nextKey: string): RestoredChatDraft => {
      cancelTimer();
      const restored = readRestoredChatDraft(nextKey);
      hydratedKeyRef.current = nextKey;
      syncedRef.current = restored;
      dirtyRef.current = false;
      latestRef.current = {
        draftKey: nextKey,
        text: restored.text,
        attachments: restored.attachments,
        workspaceRefs: restored.workspaceRefs,
        attachedImage: restored.attachedImage,
      };
      return restored;
    },
    [cancelTimer]
  );

  const migrateTo = useCallback(
    (nextKey: string) => {
      cancelTimer();
      const prevKey = hydratedKeyRef.current ?? latestRef.current.draftKey;
      if (prevKey && prevKey !== nextKey) {
        if (dirtyRef.current) persistSnapshot(prevKey);
        migrateChatDraft(prevKey, nextKey);
      } else if (dirtyRef.current) {
        persistSnapshot(nextKey);
      }
      hydratedKeyRef.current = nextKey;
      dirtyRef.current = false;
    },
    [cancelTimer, persistSnapshot]
  );

  const clear = useCallback(
    (targetKey?: string | null) => {
      cancelTimer();
      const key = targetKey ?? latestRef.current.draftKey;
      if (key) clearChatDraft(key);
      if (!targetKey || targetKey === hydratedKeyRef.current) {
        syncedRef.current = {
          text: "",
          attachments: [],
          workspaceRefs: [],
          attachedImage: null,
        };
        dirtyRef.current = false;
      }
    },
    [cancelTimer]
  );

  useDraftSyncEffects({
    draftKey, text, attachments, workspaceRefs, attachedImage, hydratedKeyRef, dirtyRef,
    syncedRef, timerRef, latestRef, onRestoreRef, cancelTimer, persistSnapshot, flush,
  });

  return useMemo(
    () => ({ flush, prepareForSwitch, restoreForKey, migrateTo, clear }),
    [flush, prepareForSwitch, restoreForKey, migrateTo, clear]
  );
}
