import { useEffect, useCallback } from "react";
import type { HighlightItem, NoteCanvasItem, NoteFolderItem, NoteItem } from "@/contracts";
import { fetchNotesApi } from "../api";
import { onVaultChange } from "../vault-events";
import type { VaultDocSummary, VaultTab } from "./useVaultState";

interface UseVaultLoaderArgs {
  loadRequest: React.RefObject<AbortController | null>;
  changedDuringLoad: React.RefObject<Map<string, NoteItem | null>>;
  setLoading: React.Dispatch<React.SetStateAction<boolean>>;
  setLoadFailed: React.Dispatch<React.SetStateAction<boolean>>;
  deletingNotes: React.RefObject<Map<string, NoteItem>>;
  setNotes: React.Dispatch<React.SetStateAction<NoteItem[]>>;
  setHighlights: React.Dispatch<React.SetStateAction<HighlightItem[]>>;
  setDocuments: React.Dispatch<React.SetStateAction<VaultDocSummary[]>>;
  setFolders: React.Dispatch<React.SetStateAction<NoteFolderItem[]>>;
  setCanvases: React.Dispatch<React.SetStateAction<NoteCanvasItem[]>>;
  setTabs: React.Dispatch<React.SetStateAction<VaultTab[]>>;
  setGraphVersion: React.Dispatch<React.SetStateAction<number>>;
}

export function useVaultLoader({
  loadRequest, changedDuringLoad, setLoading, setLoadFailed, deletingNotes, setNotes,
  setHighlights, setDocuments, setFolders, setCanvases, setTabs, setGraphVersion,
}: UseVaultLoaderArgs) {
  const loadVault = useCallback(async (opts?: { silent?: boolean }) => {
    loadRequest.current?.abort();
    const request = new AbortController();
    loadRequest.current = request;
    const changes = new Map<string, NoteItem | null>();
    changedDuringLoad.current = changes;
    if (!opts?.silent) setLoading(true);
    try {
      const data = await fetchNotesApi({
        includeHighlights: true,
        includeVaultMeta: true,
        signal: request.signal,
      });
      if (request.signal.aborted) return;
      setLoadFailed(false);
      const loadedNotes = [
        ...Array.from(changes.values()).filter((n): n is NoteItem => n !== null),
        ...data.notes.filter((n) => !changes.has(n.id)),
      ].filter((n) => !deletingNotes.current.has(n.id));
      const loadedCanvases = data.canvases || [];
      setNotes(loadedNotes);
      setHighlights(data.highlights || []);
      setDocuments(data.documents || []);
      setFolders(data.folders || []);
      setCanvases(loadedCanvases);
      // Keep open tab titles in sync after silent reload (e.g. ZIP import / folder sync)
      const noteTitleMap = new Map(
        loadedNotes.map((n) => [n.id, n.title.trim() || "Untitled"])
      );
      const canvasTitleMap = new Map(
        loadedCanvases.map((c) => [c.id, c.title])
      );
      setTabs((prev) =>
        prev.map((t) => {
          if (t.kind === "note" && t.entityId && noteTitleMap.has(t.entityId)) {
            return { ...t, title: noteTitleMap.get(t.entityId)! };
          }
          if (
            t.kind === "canvas" &&
            t.entityId &&
            canvasTitleMap.has(t.entityId)
          ) {
            return { ...t, title: canvasTitleMap.get(t.entityId)! };
          }
          return t;
        })
      );
      setGraphVersion((v) => v + 1);
    } catch {
      if (!request.signal.aborted) setLoadFailed(true);
    } finally {
      if (loadRequest.current === request) {
        loadRequest.current = null;
        changes.clear();
        setLoading(false);
      }
    }
  }, [
    changedDuringLoad, deletingNotes, loadRequest, setCanvases, setDocuments, setFolders,
    setGraphVersion, setHighlights, setLoadFailed, setLoading, setNotes, setTabs,
  ]);

  useEffect(() => {
    void loadVault();
    const unsubscribe = onVaultChange(() => void loadVault({ silent: true }));
    return () => {
      unsubscribe();
      loadRequest.current?.abort();
      loadRequest.current = null;
    };
  }, [loadRequest, loadVault]);

  return { loadVault };
}
