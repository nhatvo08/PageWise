"use client";

import { usePreferences } from "@/features/settings";
import React, { useEffect, useCallback, useRef } from "react";
import type { DocumentDetail, LearningMode } from "@/contracts";

interface UseStudyProgressArgs {
  doc: DocumentDetail;
  setDoc: React.Dispatch<React.SetStateAction<DocumentDetail>>;
  setCurrentUnit: React.Dispatch<React.SetStateAction<number>>;
  currentUnitRef: React.RefObject<number>;
}

export function useStudyProgress({
  doc,
  setDoc,
  setCurrentUnit,
  currentUnitRef,
}: UseStudyProgressArgs) {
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

  const handleToggleUnitCompleted = useCallback(
    async (targetUnit?: number) => {
      const unitIndex = targetUnit ?? currentUnitRef.current;
      try {
        const res = await fetch(`/api/documents/${doc.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ toggleUnitCompleted: unitIndex }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.completedUnits)) {
          setDoc((prev) => ({
            ...prev,
            completedUnits: data.completedUnits,
            readingProgress:
              typeof data.readingProgress === "number"
                ? data.readingProgress
                : prev.readingProgress,
          }));
        }
      } catch {
        // non-fatal
      }
    },
    [currentUnitRef, doc.id, setDoc]
  );

  const handleSetDocumentLearningMode = useCallback(
    async (mode: LearningMode) => {
      setDoc((prev) => ({ ...prev, learningMode: mode }));
      try {
        await fetch(`/api/documents/${doc.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ learningMode: mode }),
        });
      } catch {
        // non-fatal
      }
    },
    [doc.id, setDoc]
  );

  return {
    handleUnitChange,
    handleToggleUnitCompleted,
    handleSetDocumentLearningMode,
  };
}
