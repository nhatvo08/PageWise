"use client";

import { usePreferences } from "@/features/settings";
import React, { useEffect, useCallback, useRef } from "react";
import type { DocumentDetail } from "@/contracts";

interface UseStudyProgressArgs {
  doc: DocumentDetail;
  setCurrentUnit: React.Dispatch<React.SetStateAction<number>>;
}

export function useStudyProgress({ doc, setCurrentUnit }: UseStudyProgressArgs) {
  const { readerAutoSaveScroll } = usePreferences().knowledgeWorkspaceSettings;
  const progressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingUnitPersistRef = useRef<number | null>(null);

  const persistCurrentUnit = useCallback(
    (unitIndex: number) => {
      pendingUnitPersistRef.current = null;
      fetch(`/api/documents/${doc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentUnit: unitIndex }),
        keepalive: true,
      }).catch(() => {});
    },
    [doc.id]
  );

  useEffect(() => {
    return () => {
      if (progressTimerRef.current) {
        clearTimeout(progressTimerRef.current);
        progressTimerRef.current = null;
      }
      if (pendingUnitPersistRef.current !== null) {
        persistCurrentUnit(pendingUnitPersistRef.current);
      }
    };
  }, [persistCurrentUnit]);

  const handleUnitChange = useCallback(
    (unitIndex: number) => {
      setCurrentUnit((prev) => {
        if (prev === unitIndex) return prev;
        if (!readerAutoSaveScroll) return unitIndex;
        if (progressTimerRef.current) clearTimeout(progressTimerRef.current);
        pendingUnitPersistRef.current = unitIndex;
        progressTimerRef.current = setTimeout(() => {
          persistCurrentUnit(unitIndex);
        }, 900);
        return unitIndex;
      });
    },
    [persistCurrentUnit, readerAutoSaveScroll, setCurrentUnit]
  );

  return { handleUnitChange };
}
