"use client";

import React, { useEffect } from "react";
import { isEditableElement } from "./ReaderSelections";

interface UseReaderKeyboardArgs {
  setFindOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setFindFocusNonce: React.Dispatch<React.SetStateAction<number>>;
  canGoBack: boolean;
  onGoBack: () => void;
  canGoForward: boolean;
  onGoForward: () => void;
  setBookmarkShortcutNonce: React.Dispatch<React.SetStateAction<number>>;
}

export function useReaderKeyboard({
  setFindOpen, setFindFocusNonce, canGoBack, onGoBack, canGoForward, onGoForward,
  setBookmarkShortcutNonce,
}: UseReaderKeyboardArgs) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.key === "Dead") return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        // Do not hijack CodeMirror's own Ctrl+F or textarea editing inside Studio
        const active = document.activeElement as HTMLElement | null;
        if (active?.closest(".cm-editor") || active?.tagName?.toLowerCase() === "textarea") {
          return;
        }
        e.preventDefault();
        setFindOpen(true);
        setFindFocusNonce((n) => n + 1);
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.key === "ArrowLeft" && canGoBack) {
          if (isEditableElement(e.target)) return;
          e.preventDefault();
          onGoBack();
          return;
        }
        if (e.key === "ArrowRight" && canGoForward) {
          if (isEditableElement(e.target)) return;
          e.preventDefault();
          onGoForward();
          return;
        }
      }

      if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.shiftKey &&
        e.key.toLowerCase() === "b"
      ) {
        if (isEditableElement(e.target)) return;
        e.preventDefault();
        setBookmarkShortcutNonce((n) => n + 1);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    canGoBack, canGoForward, onGoBack, onGoForward, setBookmarkShortcutNonce, setFindFocusNonce,
    setFindOpen,
  ]);
}
