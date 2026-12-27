"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import type React from "react";
import type { ImperativePanelHandle } from "react-resizable-panels";
import { loadReaderPreferences, saveReaderPreferences } from "@/shared/reader-prefs";
import type { MasteryStatus } from "@/lib/learning/mastery";
import type { NavigationRequest, StudioTab } from "@/contracts";

export function useWorkspaceLayoutPrefs(
  initialTab?: StudioTab,
  initialOpenNoteId?: string | null
) {
  const studioPanelRef = useRef<ImperativePanelHandle | null>(null);
  const [activeTab, setActiveTab] = useState<StudioTab>(
    initialTab || (initialOpenNoteId ? "notes" : "chat")
  );
  const [swapped, setSwapped] = useState(false);
  const [studioCollapsed, setStudioCollapsedState] = useState(false);
  const [mobilePane, setMobilePane] = useState<"reader" | "studio">(
    initialOpenNoteId || initialTab ? "studio" : "reader"
  );
  const prefsHydratedRef = useRef(false);
  const userToggledSwapRef = useRef(false);
  const userChangedCollapsedRef = useRef(false);
  const initialMountRef = useRef({ initialTab, initialOpenNoteId });

  const setStudioCollapsed = useCallback((collapsed: boolean) => {
    setStudioCollapsedState(collapsed);
  }, []);

  useEffect(() => {
    const prefs = loadReaderPreferences();
    if (!userToggledSwapRef.current && prefs.swapped) {
      setSwapped(true);
    }
    if (
      !initialMountRef.current.initialTab &&
      !initialMountRef.current.initialOpenNoteId &&
      prefs.activeTab !== "chat"
    ) {
      setActiveTab(prefs.activeTab);
    }
    if (!userChangedCollapsedRef.current && prefs.studioCollapsed) {
      setStudioCollapsedState(true);
    }
    prefsHydratedRef.current = true;
  }, []);

  useEffect(() => {
    if (!prefsHydratedRef.current) return;
    saveReaderPreferences({ activeTab });
  }, [activeTab]);

  const openStudioPanel = useCallback(() => {
    if (studioCollapsed) {
      userChangedCollapsedRef.current = true;
      studioPanelRef.current?.expand();
      setStudioCollapsedState(false);
      saveReaderPreferences({ studioCollapsed: false });
    }
    setMobilePane("studio");
  }, [studioCollapsed]);

  const handleToggleStudio = useCallback(() => {
    userChangedCollapsedRef.current = true;
    if (studioCollapsed) {
      studioPanelRef.current?.expand();
      setStudioCollapsedState(false);
      saveReaderPreferences({ studioCollapsed: false });
    } else {
      studioPanelRef.current?.collapse();
      setStudioCollapsedState(true);
      saveReaderPreferences({ studioCollapsed: true });
    }
  }, [studioCollapsed]);

  const toggleSwapped = useCallback(() => {
    userToggledSwapRef.current = true;
    setSwapped((prev) => {
      const next = !prev;
      saveReaderPreferences({ swapped: next });
      return next;
    });
  }, []);

  return {
    studioPanelRef,
    activeTab,
    setActiveTab,
    swapped,
    toggleSwapped,
    studioCollapsed,
    setStudioCollapsed,
    mobilePane,
    setMobilePane,
    openStudioPanel,
    handleToggleStudio,
  };
}

export function useDocumentMastery(docId: string) {
  const [weakSpotCount, setWeakSpotCount] = useState(0);
  const [unitMasteryMap, setUnitMasteryMap] = useState<
    Map<number, { status: MasteryStatus; masteryScore: number | null }>
  >(() => new Map());

  const refreshWeakSpotCount = useCallback(async () => {
    try {
      const res = await fetch(`/api/learning/mastery?documentId=${docId}`);
      if (!res.ok) return;
      const data = await res.json();
      if (typeof data?.mastery?.weakSpotCount === "number") {
        setWeakSpotCount(data.mastery.weakSpotCount);
      }
      if (Array.isArray(data?.mastery?.units)) {
        const nextMap = new Map<
          number,
          { status: MasteryStatus; masteryScore: number | null }
        >();
        for (const u of data.mastery.units) {
          nextMap.set(u.unitIndex, {
            status: u.status,
            masteryScore: u.masteryScore ?? null,
          });
        }
        setUnitMasteryMap(nextMap);
      }
    } catch {
      // non-fatal
    }
  }, [docId]);

  useEffect(() => {
    void refreshWeakSpotCount();
  }, [refreshWeakSpotCount]);

  return {
    weakSpotCount,
    setWeakSpotCount,
    unitMasteryMap,
    refreshWeakSpotCount,
  };
}

export function useWorkspaceNavigation({
  initialUnit,
  initialTab,
  initialOpenNoteId,
  currentUnitRef,
  setCurrentUnit,
  setActiveTab,
  setMobilePane,
  setOpenNoteId,
  handleUnitChange,
  recordJump,
  goBack,
  goForward,
}: {
  initialUnit?: number;
  initialTab?: StudioTab;
  initialOpenNoteId: string | null;
  currentUnitRef: React.MutableRefObject<number>;
  setCurrentUnit: (unit: number) => void;
  setActiveTab: (tab: StudioTab) => void;
  setMobilePane: (pane: "reader" | "studio") => void;
  setOpenNoteId: (id: string | null) => void;
  handleUnitChange: (unitIndex: number) => void;
  recordJump: (
    fromUnit: number,
    target: { unitIndex: number; snippet?: string; highlightId?: string }
  ) => void;
  goBack: () => { unitIndex: number; snippet?: string; highlightId?: string } | null;
  goForward: () => { unitIndex: number; snippet?: string; highlightId?: string } | null;
}) {
  const navNonceRef = useRef(1);
  const [navigationRequest, setNavigationRequest] =
    useState<NavigationRequest | null>(
      initialUnit ? { unitIndex: initialUnit, nonce: 1 } : null
    );

  const mountedSyncRef = useRef(false);
  useEffect(() => {
    if (!mountedSyncRef.current) {
      mountedSyncRef.current = true;
      return;
    }
    if (initialUnit && initialUnit > 0) {
      setCurrentUnit(initialUnit);
      setNavigationRequest({
        unitIndex: initialUnit,
        nonce: (navNonceRef.current += 1),
      });
    }
    if (initialTab) {
      setActiveTab(initialTab);
      setMobilePane("studio");
    } else if (initialOpenNoteId) {
      setActiveTab("notes");
    }
    if (initialOpenNoteId) {
      setOpenNoteId(initialOpenNoteId);
      setMobilePane("studio");
    }
  }, [initialUnit, initialTab, initialOpenNoteId, setActiveTab, setCurrentUnit, setMobilePane, setOpenNoteId]);

  const handleNavigate = useCallback(
    (
      unitIndex: number,
      snippet?: string,
      opts?: {
        highlightId?: string;
        matchOccurrenceIndex?: number;
        recordHistory?: boolean;
      }
    ) => {
      if (opts?.recordHistory !== false) {
        recordJump(currentUnitRef.current, {
          unitIndex,
          snippet,
          highlightId: opts?.highlightId,
        });
      }
      handleUnitChange(unitIndex);
      setNavigationRequest({
        unitIndex,
        snippet,
        highlightId: opts?.highlightId,
        matchOccurrenceIndex: opts?.matchOccurrenceIndex,
        nonce: (navNonceRef.current += 1),
      });
      setMobilePane("reader");
    },
    [currentUnitRef, handleUnitChange, recordJump, setMobilePane]
  );

  const handleGoBack = useCallback(() => {
    const target = goBack();
    if (!target) return;
    handleNavigate(target.unitIndex, target.snippet, {
      highlightId: target.highlightId,
      recordHistory: false,
    });
  }, [goBack, handleNavigate]);

  const handleGoForward = useCallback(() => {
    const target = goForward();
    if (!target) return;
    handleNavigate(target.unitIndex, target.snippet, {
      highlightId: target.highlightId,
      recordHistory: false,
    });
  }, [goForward, handleNavigate]);

  const pageCaptureRef = useRef<(() => Promise<string | null>) | null>(null);
  const registerPageCapture = useCallback(
    (fn: (() => Promise<string | null>) | null) => {
      pageCaptureRef.current = fn;
    },
    []
  );
  const captureCurrentPageSnapshot = useCallback(async () => {
    if (!pageCaptureRef.current) return null;
    try {
      return await pageCaptureRef.current();
    } catch {
      return null;
    }
  }, []);

  return {
    navigationRequest,
    handleNavigate,
    handleGoBack,
    handleGoForward,
    registerPageCapture,
    captureCurrentPageSnapshot,
  };
}
