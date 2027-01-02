import { useCallback } from "react";
import { clearChatDraft, sessionDraftKey } from "../draft-store";
import type { ReaderChatState } from "./useReaderChatState";

export function useReaderSessionActions({
  sessions, activeSessionId, savingTitle, editingTitle, setIsEditingTitle, setSavingTitle,
  setErrorMsg, setSessions, sessionsRef, creatingSession, deletingSession, cancelPendingAsync,
  resetComposerContext, lastUserSelectionRef, activeSessionIdRef, setMessages,
  setActiveSessionId, applyRestoredDraft, drafts, uploadEpochRef, setMessageRetry,
}: ReaderChatState) {
  const activeSession = sessions.find((s) => s.id === activeSessionId) || null;

  const handleSaveRename = useCallback(async () => {
    if (!activeSessionId || savingTitle) return;
    const trimmed = editingTitle.trim();
    if (!trimmed) return;
    if (activeSession && trimmed === activeSession.title) {
      setIsEditingTitle(false);
      return;
    }

    setSavingTitle(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ai/sessions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: activeSessionId, title: trimmed }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }
      const data = await res.json();
      const updatedTitle = data?.session?.title || trimmed;
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSessionId ? { ...s, title: updatedTitle } : s
        )
      );
      setIsEditingTitle(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to rename session"
      );
    } finally {
      setSavingTitle(false);
    }
  }, [
    activeSession, activeSessionId, editingTitle, savingTitle, setErrorMsg, setIsEditingTitle,
    setSavingTitle, setSessions,
  ]);

  const handleDeleteSession = useCallback(async () => {
    if (!activeSessionId || sessionsRef.current.length <= 1 || creatingSession.current || deletingSession.current) return;
    deletingSession.current = true;
    cancelPendingAsync();
    resetComposerContext();
    lastUserSelectionRef.current = null;
    setIsEditingTitle(false);
    setErrorMsg(null);
    const epoch = uploadEpochRef.current;
    const toDelete = activeSessionId;
    try {
      const res = await fetch(`/api/ai/sessions?sessionId=${encodeURIComponent(toDelete)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }
      clearChatDraft(sessionDraftKey(toDelete));
      const nextList = sessionsRef.current.filter((s) => s.id !== toDelete);
      const nextActive = nextList[0]?.id || "";
      sessionsRef.current = nextList;
      setSessions((prev) => prev.filter((s) => s.id !== toDelete));
      if (nextActive && activeSessionIdRef.current === toDelete) {
        setMessages([]);
        setActiveSessionId(nextActive);
      }
    } catch (err) {
      if (epoch !== uploadEpochRef.current || activeSessionIdRef.current !== toDelete) return;
      applyRestoredDraft(drafts.restoreForKey(sessionDraftKey(toDelete)));
      setMessageRetry((value) => value + 1);
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete session");
    } finally {
      deletingSession.current = false;
    }
  }, [
    activeSessionId, activeSessionIdRef, cancelPendingAsync, creatingSession, deletingSession,
    applyRestoredDraft, drafts, uploadEpochRef, setMessageRetry,
    lastUserSelectionRef, resetComposerContext, sessionsRef, setActiveSessionId, setErrorMsg,
    setIsEditingTitle, setMessages, setSessions,
  ]);

  return { activeSession, handleSaveRename, handleDeleteSession };
}
