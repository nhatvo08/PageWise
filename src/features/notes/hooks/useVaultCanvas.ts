import { useCallback } from "react";
import type { NoteCanvasItem } from "@/contracts";
import { createCanvasApi, deleteCanvasApi, updateCanvasApi } from "../api";
import type { VaultTab } from "./useVaultState";

interface UseVaultCanvasArgs {
  locale: "vi" | "en";
  setCanvases: React.Dispatch<React.SetStateAction<NoteCanvasItem[]>>;
  openCanvasTab: (canvas: NoteCanvasItem, options?: { inSplit?: boolean; }) => void;
  setTabs: React.Dispatch<React.SetStateAction<VaultTab[]>>;
  setDeletingCanvasIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  closeTab: (key: string) => void;
}

export function useVaultCanvas({
  locale, setCanvases, openCanvasTab, setTabs, setDeletingCanvasIds, closeTab,
}: UseVaultCanvasArgs) {
  const handleCreateCanvas = useCallback(
    async (title?: string, folderId: string | null = null) => {
      const { canvas } = await createCanvasApi({
        title: title || (locale === "vi" ? "Bảng Canvas mới" : "New Canvas"),
        folderId,
      });
      setCanvases((prev) => [canvas, ...prev]);
      openCanvasTab(canvas);
      return canvas;
    },
    [locale, openCanvasTab, setCanvases]
  );

  const handleCanvasUpdated = useCallback((updated: NoteCanvasItem) => {
    setCanvases((prev) =>
      prev.map((c) => (c.id === updated.id ? updated : c))
    );
    setTabs((prev) =>
      prev.map((t) =>
        t.key === `canvas:${updated.id}` ? { ...t, title: updated.title } : t
      )
    );
  }, [setCanvases, setTabs]);

  const registerAndOpenCanvas = useCallback(
    (created: NoteCanvasItem) => {
      setCanvases((prev) => [
        created,
        ...prev.filter((c) => c.id !== created.id),
      ]);
      openCanvasTab(created);
    },
    [openCanvasTab, setCanvases]
  );

  const handleMoveCanvasToFolder = useCallback(
    async (canvasId: string, folderId: string | null) => {
      const { canvas } = await updateCanvasApi(canvasId, { folderId });
      handleCanvasUpdated(canvas);
    },
    [handleCanvasUpdated]
  );

  const handleRenameCanvas = useCallback(
    async (canvasId: string, title: string) => {
      const { canvas } = await updateCanvasApi(canvasId, { title });
      handleCanvasUpdated(canvas);
    },
    [handleCanvasUpdated]
  );

  const handleDeleteCanvas = useCallback(
    async (canvasId: string) => {
      setDeletingCanvasIds((prev) => new Set(prev).add(canvasId));
      try {
        await deleteCanvasApi(canvasId);
        setCanvases((prev) => prev.filter((c) => c.id !== canvasId));
        closeTab(`canvas:${canvasId}`);
      } finally {
        setDeletingCanvasIds((prev) => {
          const next = new Set(prev);
          next.delete(canvasId);
          return next;
        });
      }
    },
    [closeTab, setCanvases, setDeletingCanvasIds]
  );

  return {
    handleCreateCanvas, registerAndOpenCanvas, handleCanvasUpdated, handleRenameCanvas,
    handleMoveCanvasToFolder, handleDeleteCanvas,
  };
}
