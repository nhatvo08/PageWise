"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useVaultState } from "../../hooks/useVaultState";

interface UseVaultUrlArgs {
  vault: ReturnType<typeof useVaultState>;
  initializedFromUrlRef: React.RefObject<string | null>;
  searchParams: ReturnType<typeof useSearchParams>;
  runSafe: <T>(fn: () => Promise<T>, fallbackVi: string, fallbackEn: string) => Promise<T | null>;
  router: ReturnType<typeof useRouter>;
  setUrlDocFilter: React.Dispatch<React.SetStateAction<string | undefined>>;
  setPendingHeading: React.Dispatch<React.SetStateAction<{ noteId: string; heading?: string; line?: number; } | null>>;
}

export function useVaultUrl({
  vault, initializedFromUrlRef, searchParams, runSafe, router, setUrlDocFilter,
  setPendingHeading,
}: UseVaultUrlArgs) {
  useEffect(() => {
    if (vault.loading || vault.loadFailed) return;
    const query = searchParams.toString();
    if (initializedFromUrlRef.current === query) return;
    const firstLoad = initializedFromUrlRef.current === null;
    initializedFromUrlRef.current = query;

    const noteId = searchParams.get("noteId");
    const docId = searchParams.get("documentId");
    const canvasId = searchParams.get("canvasId");
    const view = searchParams.get("view");
    const shouldCreateNew = searchParams.get("new") === "1";

    if (shouldCreateNew) {
      void runSafe(
        () => vault.handleCreateNote({}),
        "Không thể tạo ghi chú mới.",
        "Failed to create new note."
      );
      router.replace("/notes");
      return;
    }

    if (docId) {
      setUrlDocFilter(docId);
    }

    if (noteId) {
      const target = vault.noteById.get(noteId);
      if (target) {
        vault.openNoteTab(target);
        const anchor = searchParams.get("heading");
        if (anchor) setPendingHeading({ noteId, heading: anchor });
        return;
      }
    }
    if (docId) {
      const firstDocNote = vault.notes.find((n) => n.documentId === docId);
      if (firstDocNote) {
        vault.openNoteTab(firstDocNote);
        return;
      }
    }
    if (canvasId) {
      const target = vault.canvases.find((c) => c.id === canvasId);
      if (target) {
        vault.openCanvasTab(target);
        return;
      }
    }
    if (view === "graph") {
      vault.openGraphTab();
      return;
    }
    if (firstLoad && vault.notes.length > 0 && vault.tabs.length === 0) {
      vault.openNoteTab(vault.notes[0]);
    }
  }, [
    vault, searchParams, router, runSafe, initializedFromUrlRef, setUrlDocFilter,
    setPendingHeading,
  ]);
}
