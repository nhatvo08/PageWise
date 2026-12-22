"use client";

import { useCallback, useEffect, useRef } from "react";
import type { JsonCanvasData, NoteCanvasItem } from "@/contracts";
import { useVaultAutosave } from "../../hooks/useVaultAutosave";
import { updateCanvasApi } from "../../api";
import { getActivePageView } from "./canvas-pages";

interface UseCanvasPersistenceOptions {
  canvas: NoteCanvasItem;
  isDeleted: boolean;
  onCanvasUpdated: (canvas: NoteCanvasItem) => void;
  rawLatestRef: React.MutableRefObject<JsonCanvasData>;
  titleRef: React.MutableRefObject<string>;
  onExternalSync: (nextTitle: string, nextRaw: JsonCanvasData) => void;
}

export function useCanvasPersistence({
  canvas,
  isDeleted,
  onCanvasUpdated,
  rawLatestRef,
  titleRef,
  onExternalSync,
}: UseCanvasPersistenceOptions) {
  const sync = useRef(onExternalSync);
  sync.current = onExternalSync;
  const title = titleRef.current.trim() || "Canvas";
  const data = rawLatestRef.current;
  const { saveState, triggerSave, persist, dirty } = useVaultAutosave({
    key: "canvas:" + canvas.id,
    delay: 650,
    disabled: () => isDeleted,
    optimistic: () => onCanvasUpdated({
      ...canvas, title: titleRef.current.trim() || "Canvas", data: rawLatestRef.current,
    }),
    save: async (leaving) => {
      // Use the full model, never the secondary page projected into root nodes.
      const result = await updateCanvasApi(canvas.id, {
        title, data,
      }, leaving);
      onCanvasUpdated(result.canvas);
    },
  });

  useEffect(() => {
    if (dirty()) return;
    rawLatestRef.current = canvas.data;
    titleRef.current = canvas.title;
    sync.current(canvas.title, canvas.data);
  }, [canvas, dirty, rawLatestRef, titleRef]);

  const getActiveViewSnapshot = useCallback(
    () => getActivePageView(rawLatestRef.current),
    [rawLatestRef]
  );

  return {
    saveState,
    persist,
    triggerSave,
    getActiveViewSnapshot,
  };
}
