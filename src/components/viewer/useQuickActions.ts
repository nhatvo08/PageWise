"use client";

import React, { useCallback } from "react";
import type { TextSelectionInfo } from "./types";
import { type GeneratedQuickCard, type QuickAskTurn } from "./QuickAiCardBody";
import type { QuickCardAction } from "./SelectionQuickCard";

interface UseQuickActionsArgs {
  rafRef: React.RefObject<number | null>;
  abortRef: React.RefObject<AbortController | null>;
  setLoading: React.Dispatch<React.SetStateAction<boolean>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  setContent: React.Dispatch<React.SetStateAction<string>>;
  setCards: React.Dispatch<React.SetStateAction<GeneratedQuickCard[]>>;
  setSavedCardIndices: React.Dispatch<React.SetStateAction<Set<number>>>;
  setSavedNote: React.Dispatch<React.SetStateAction<boolean>>;
  documentId: string;
  locale: "vi" | "en";
  selection: TextSelectionInfo | null;
  askInput: string;
  loading: boolean;
  askHistory: QuickAskTurn[];
  setAskInput: React.Dispatch<React.SetStateAction<string>>;
  setAskHistory: React.Dispatch<React.SetStateAction<QuickAskTurn[]>>;
}

export function useQuickActions({
  rafRef, abortRef, setLoading, setErrorMsg, setContent, setCards, setSavedCardIndices,
  setSavedNote, documentId, locale, selection, askInput, loading, askHistory, setAskInput,
  setAskHistory,
}: UseQuickActionsArgs) {
  const streamResponse = useCallback(
    async (
      res: Response,
      ctrl: AbortController,
      onChunk: (fullText: string) => void
    ) => {
      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      const flush = () => {
        rafRef.current = null;
        if (abortRef.current === ctrl) onChunk(acc);
      };
      if (reader) {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          acc += decoder.decode(value, { stream: true });
          if (rafRef.current === null) {
            rafRef.current = requestAnimationFrame(flush);
          }
        }
        const tail = decoder.decode();
        if (tail) acc += tail;
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        flush();
      }
      return acc;
    },
    [abortRef, rafRef]
  );

  const runQuickAction = useCallback(
    async (sel: TextSelectionInfo, act: QuickCardAction) => {
      if (act === "ask") return;
      abortRef.current?.abort();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      const ctrl = new AbortController();
      abortRef.current = ctrl;

      setLoading(true);
      setErrorMsg(null);
      setContent("");
      setCards([]);
      setSavedCardIndices(new Set());
      setSavedNote(false);

      try {
        const res = await fetch("/api/ai/quick", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ctrl.signal,
          body: JSON.stringify({
            documentId,
            action: act,
            selectedText: sel.text,
            unitIndex: sel.unitIndex,
            unitLabel: sel.unitLabel,
            locale,
          }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || `HTTP ${res.status}`);
        }
        if (act === "flashcard") {
          const data = await res.json();
          if (abortRef.current === ctrl) setCards(data.cards || []);
        } else {
          await streamResponse(res, ctrl, (text) => setContent(text));
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        if (abortRef.current === ctrl) {
          setErrorMsg(
            err instanceof Error ? err.message : "Quick AI request failed"
          );
        }
      } finally {
        if (abortRef.current === ctrl) setLoading(false);
      }
    },
    [
      abortRef, documentId, locale, rafRef, setCards, setContent, setErrorMsg, setLoading,
      setSavedCardIndices, setSavedNote, streamResponse,
    ]
  );

  const handleSubmitAsk = useCallback(async () => {
    if (!selection) return;
    const question = askInput.trim();
    if (!question || loading) return;

    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    const priorHistory = askHistory;
    setAskInput("");
    setErrorMsg(null);
    setLoading(true);
    setAskHistory([
      ...priorHistory,
      { role: "user", content: question },
      { role: "assistant", content: "" },
    ]);

    try {
      const res = await fetch("/api/ai/quick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ctrl.signal,
        body: JSON.stringify({
          documentId,
          action: "ask",
          selectedText: selection.text,
          question,
          history: priorHistory,
          unitIndex: selection.unitIndex,
          unitLabel: selection.unitLabel,
          locale,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }
      await streamResponse(res, ctrl, (text) => {
        setAskHistory((prev) => {
          const next = [...prev];
          if (next.length > 0 && next[next.length - 1].role === "assistant") {
            next[next.length - 1] = { role: "assistant", content: text };
          }
          return next;
        });
      });
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
      if (abortRef.current === ctrl) {
        setErrorMsg(
          err instanceof Error ? err.message : "Quick AI request failed"
        );
      }
    } finally {
      if (abortRef.current === ctrl) setLoading(false);
    }
  }, [
    abortRef, askHistory, askInput, documentId, loading, locale, selection, setAskHistory,
    setAskInput, setErrorMsg, setLoading, streamResponse,
  ]);

  return { runQuickAction, handleSubmitAsk };
}
