import { useCallback, useEffect, useRef } from "react";
import { saveReaderPreferences } from "@/shared/reader-prefs";
import type { TutorMode } from "@/contracts";
import { sessionDraftKey } from "../draft-store";
import type { ReaderSendOptions } from "./useReaderChatState";
import type { ReaderChatState } from "./useReaderChatState";

interface UseReaderSessionSelectionArgs {
  sendMessage: (textToSend: string, opts?: ReaderSendOptions) => Promise<void>;
}

function usePendingTriggerEffect(
  state: ReaderChatState,
  sendMessage: UseReaderSessionSelectionArgs["sendMessage"]
) {
  const {
    pendingTrigger, activeSessionId, uploadingAttachments, streaming, loadedSessionId,
    onConsumeTrigger, setAttachedImage, setAttachedSelection, setScope,
    lastNonSelectionScopeRef, videoStudy, currentUnit,
  } = state;
  const lastTriggerNonce = useRef<number>(0);

  useEffect(() => {
    if (!pendingTrigger || pendingTrigger.nonce === lastTriggerNonce.current) return;
    if (!activeSessionId || uploadingAttachments || streaming || loadedSessionId !== activeSessionId) {
      return;
    }

    lastTriggerNonce.current = pendingTrigger.nonce;
    onConsumeTrigger?.();

    const { selection, customPrompt, imageDataUrl, overrideScope, unitIndex } = pendingTrigger;
    if (imageDataUrl) setAttachedImage(imageDataUrl);
    if (selection) {
      setAttachedSelection(selection);
      setScope("selection");
    } else if (overrideScope) {
      setAttachedSelection(null);
      if (overrideScope !== "selection") lastNonSelectionScopeRef.current = overrideScope;
      setScope(overrideScope);
    }

    if (customPrompt || imageDataUrl) {
      void sendMessage(customPrompt || "", {
        preserveDraft: videoStudy,
        overrideScope: selection ? "selection" : overrideScope || "book",
        overrideSelection: selection ?? null,
        overrideImage: imageDataUrl ?? null,
        overrideUnit: unitIndex ?? selection?.unitIndex ?? currentUnit,
      });
    }
  }, [
    pendingTrigger, videoStudy, activeSessionId, loadedSessionId, uploadingAttachments,
    streaming, currentUnit, onConsumeTrigger, sendMessage, setAttachedImage,
    setAttachedSelection, setScope, lastNonSelectionScopeRef,
  ]);
}

export function useReaderSessionSelection(
  state: ReaderChatState,
  { sendMessage }: UseReaderSessionSelectionArgs
) {
  const {
    activeSessionIdRef, cancelPendingAsync, resetComposerContext, lastUserSelectionRef,
    setErrorMsg, setMessages, setFollowups, setIsEditingTitle, setActiveSessionId,
    setTutorMode, setSessions, userChangedScopeRef, lastNonSelectionScopeRef, setScope,
    setAttachedSelection, creatingSession, deletingSession, uploadEpochRef, documentId,
    newSessionLabel, tutorMode, sessionsRef, drafts, applyRestoredDraft,
  } = state;
  usePendingTriggerEffect(state, sendMessage);

  const handleSelectSession = useCallback(
    (nextSessionId: string) => {
      if (nextSessionId === activeSessionIdRef.current) return;
      cancelPendingAsync();
      resetComposerContext();
      lastUserSelectionRef.current = null;
      setErrorMsg(null);
      // Never leave the previous conversation actionable while the next one
      // is loading; edit/regenerate would otherwise target the wrong session.
      setMessages([]);
      setFollowups([]);
      setIsEditingTitle(false);
      setActiveSessionId(nextSessionId);
    },
    [
      activeSessionIdRef, cancelPendingAsync, lastUserSelectionRef, resetComposerContext,
      setActiveSessionId, setErrorMsg, setFollowups, setIsEditingTitle, setMessages,
    ]
  );

  const handleSelectTutorMode = useCallback((nextMode: TutorMode) => {
    setTutorMode(nextMode);
    const sid = activeSessionIdRef.current;
    if (!sid) return;
    setSessions((prev) =>
      prev.map((s) => (s.id === sid ? { ...s, mode: nextMode } : s))
    );
    fetch("/api/ai/sessions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: sid, mode: nextMode }),
    }).catch(() => {});
  }, [activeSessionIdRef, setSessions, setTutorMode]);

  const handleScopeChange = useCallback((nextScope: "unit" | "book") => {
    userChangedScopeRef.current = true;
    lastNonSelectionScopeRef.current = nextScope;
    setScope(nextScope);
    setAttachedSelection(null);
    saveReaderPreferences({ chatScope: nextScope });
  }, [lastNonSelectionScopeRef, setAttachedSelection, setScope, userChangedScopeRef]);

  const handleClearSelection = useCallback(() => {
    setAttachedSelection(null);
    setScope(lastNonSelectionScopeRef.current);
  }, [lastNonSelectionScopeRef, setAttachedSelection, setScope]);

  const handleCreateSession = useCallback(async (): Promise<string | null> => {
    if (creatingSession.current || deletingSession.current) return null;
    creatingSession.current = true;
    cancelPendingAsync();
    resetComposerContext();
    const epoch = uploadEpochRef.current;
    lastUserSelectionRef.current = null;
    setIsEditingTitle(false);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ai/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          title: newSessionLabel,
          mode: tutorMode,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      if (epoch !== uploadEpochRef.current) return null;
      if (data.session) {
        sessionsRef.current = [data.session, ...sessionsRef.current];
        setSessions((prev) => [data.session, ...prev]);
        setActiveSessionId(data.session.id);
        setMessages([]);
        setFollowups([]);
        return data.session.id as string;
      }
      return null;
    } catch (err) {
      if (epoch !== uploadEpochRef.current) return null;
      if (activeSessionIdRef.current) {
        applyRestoredDraft(drafts.restoreForKey(sessionDraftKey(activeSessionIdRef.current)));
      }
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to create session"
      );
      return null;
    } finally {
      creatingSession.current = false;
    }
  }, [
    activeSessionIdRef, applyRestoredDraft, cancelPendingAsync, creatingSession, deletingSession,
    documentId, drafts, lastUserSelectionRef, newSessionLabel, resetComposerContext, sessionsRef,
    setActiveSessionId, setErrorMsg, setFollowups, setIsEditingTitle, setMessages, setSessions,
    tutorMode, uploadEpochRef,
  ]);

  return {
    handleSelectSession, handleSelectTutorMode, handleScopeChange, handleClearSelection,
    handleCreateSession,
  };
}
