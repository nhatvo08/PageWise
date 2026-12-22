"use client";

import { usePreferences } from "@/features/settings";
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
} from "react";
import type { ImperativePanelHandle } from "react-resizable-panels";
import { useStudyTime } from "@/shared/useStudyTime";
import {
  loadReaderPreferences,
  saveReaderPreferences,
} from "@/shared/reader-prefs";
import { useApp } from "@/components/providers/AppProvider";
import { buildDocumentUnits, getUnitOption } from "@/lib/learning/units";
import type { PendingChatTrigger } from "@/features/chat";
import { useNavigationHistory } from "@/components/viewer/useNavigationHistory";
import type { TocItem } from "@/lib/adapters/types";
import { studyVideoId } from "@/lib/adapters/youtube-url";
import type { MasteryStatus } from "@/lib/learning/mastery";
import type { DocumentDetail, NavigationRequest, StudioTab } from "@/contracts";
import { useWorkspaceAnnotations } from "./hooks/useWorkspaceAnnotations";
import { useWorkspaceStudyActions } from "./hooks/useWorkspaceStudyActions";
import type {
  QuickCardInstance,
  WorkspaceContextValue,
  WorkspaceLayoutContextValue,
  WorkspaceProviderProps,
  WorkspaceReadingContextValue,
} from "./workspace-types";

export type {
  QuickCardInstance,
  WorkspaceContextValue,
  WorkspaceLayoutContextValue,
  WorkspaceProviderProps,
  WorkspaceReadingContextValue,
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
const WorkspaceReadingContext =
  createContext<WorkspaceReadingContextValue | null>(null);
const WorkspaceLayoutContext =
  createContext<WorkspaceLayoutContextValue | null>(null);

export function WorkspaceProvider({
  initialDocument,
  initialHighlights = [],
  initialNotes = [],
  initialBookmarks = [],
  initialUnit,
  initialTab,
  initialOpenNoteId = null,
  children,
}: WorkspaceProviderProps) {
  const { locale } = useApp();
  const studioPanelRef = useRef<ImperativePanelHandle | null>(null);

  const [doc, setDoc] = useState<DocumentDetail>(initialDocument);
  const [currentUnit, setCurrentUnit] = useState<number>(
    initialUnit || initialDocument.currentUnit || 1
  );
  const currentUnitRef = useRef(currentUnit);
  currentUnitRef.current = currentUnit;

  const {
    canGoBack,
    canGoForward,
    backTarget,
    forwardTarget,
    recordJump,
    goBack,
    goForward,
  } = useNavigationHistory(doc.id);

  const [activeTab, setActiveTab] = useState<StudioTab>(
    initialTab || (initialOpenNoteId ? "notes" : "chat")
  );
  const [swapped, setSwapped] = useState(false);
  const [studioCollapsed, setStudioCollapsedState] = useState(false);
  const prefsHydratedRef = useRef(false);
  const userToggledSwapRef = useRef(false);
  const userChangedCollapsedRef = useRef(false);

  const setStudioCollapsed = useCallback((collapsed: boolean) => {
    setStudioCollapsedState(collapsed);
  }, []);

  useEffect(() => {
    const prefs = loadReaderPreferences();
    if (!userToggledSwapRef.current && prefs.swapped) {
      setSwapped(true);
    }
    if (!initialTab && !initialOpenNoteId && prefs.activeTab !== "chat") {
      setActiveTab(prefs.activeTab);
    }
    if (!userChangedCollapsedRef.current && prefs.studioCollapsed) {
      setStudioCollapsedState(true);
    }
    prefsHydratedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!prefsHydratedRef.current) return;
    saveReaderPreferences({ activeTab });
  }, [activeTab]);

  const [mobilePane, setMobilePane] = useState<"reader" | "studio">(
    initialOpenNoteId || initialTab ? "studio" : "reader"
  );
  const navNonceRef = useRef(1);
  const [navigationRequest, setNavigationRequest] =
    useState<NavigationRequest | null>(
      initialUnit ? { unitIndex: initialUnit, nonce: 1 } : null
    );
  const [pendingChatTrigger, setPendingChatTrigger] =
    useState<PendingChatTrigger | null>(null);
  const clearPendingChatTrigger = useCallback(
    () => setPendingChatTrigger(null),
    []
  );

  const [weakSpotCount, setWeakSpotCount] = useState(0);
  const [unitMasteryMap, setUnitMasteryMap] = useState<
    Map<number, { status: MasteryStatus; masteryScore: number | null }>
  >(() => new Map());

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

  const units = useMemo(() => buildDocumentUnits(doc, locale), [doc, locale]);
  const currentUnitLabel = useMemo(
    () => getUnitOption(units, currentUnit, doc.fileType, locale).displayLabel,
    [units, currentUnit, doc.fileType, locale]
  );

  const annotations = useWorkspaceAnnotations({
    docId: doc.id,
    initialHighlights,
    initialBookmarks,
    openStudioPanel,
    setActiveTab,
    setPendingChatTrigger,
  });

  const studyActions = useWorkspaceStudyActions({
    docId: doc.id,
    docFileType: doc.fileType,
    locale,
    units,
    currentUnit,
    initialNotes,
    initialOpenNoteId,
    openStudioPanel,
    setActiveTab,
    setPendingChatTrigger,
  });
  const { setOpenNoteId } = studyActions;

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
  }, [initialUnit, initialTab, initialOpenNoteId, setOpenNoteId]);

  const refreshWeakSpotCount = useCallback(async () => {
    try {
      const res = await fetch(`/api/learning/mastery?documentId=${doc.id}`);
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
  }, [doc.id]);

  useEffect(() => {
    void refreshWeakSpotCount();
  }, [refreshWeakSpotCount]);

  useStudyTime(doc.id);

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
    [persistCurrentUnit, readerAutoSaveScroll]
  );

  const handleTocChange = useCallback((nextToc: TocItem[]) => {
    setDoc((prev) => ({ ...prev, toc: nextToc }));
  }, []);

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
    [handleUnitChange, recordJump]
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

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      doc,
      units,
      currentUnit,
      currentUnitLabel,
      activeTab,
      setActiveTab,
      swapped,
      toggleSwapped,
      studioCollapsed,
      setStudioCollapsed,
      studioPanelRef,
      mobilePane,
      setMobilePane,
      navigationRequest,
      canGoBack,
      canGoForward,
      backTarget,
      forwardTarget,
      handleGoBack,
      handleGoForward,
      pendingChatTrigger,
      clearPendingChatTrigger,
      weakSpotCount,
      setWeakSpotCount,
      unitMasteryMap,
      refreshWeakSpotCount,
      handleUnitChange,
      handleTocChange,
      handleNavigate,
      handleToggleStudio,
      registerPageCapture,
      captureCurrentPageSnapshot,
      ...annotations,
      ...studyActions,
    }),
    [
      doc,
      units,
      currentUnit,
      currentUnitLabel,
      activeTab,
      swapped,
      toggleSwapped,
      studioCollapsed,
      setStudioCollapsed,
      mobilePane,
      navigationRequest,
      canGoBack,
      canGoForward,
      backTarget,
      forwardTarget,
      handleGoBack,
      handleGoForward,
      pendingChatTrigger,
      clearPendingChatTrigger,
      weakSpotCount,
      unitMasteryMap,
      refreshWeakSpotCount,
      handleUnitChange,
      handleTocChange,
      handleNavigate,
      handleToggleStudio,
      registerPageCapture,
      captureCurrentPageSnapshot,
      annotations,
      studyActions,
    ]
  );

  const displayType = studyVideoId(doc) ? "YouTube" : doc.fileType;
  const readingValue = useMemo<WorkspaceReadingContextValue>(
    () => ({
      docTitle: doc.title,
      docFileType: displayType,
      totalUnits: doc.totalUnits,
      currentUnit,
      currentUnitLabel,
      navigationRequest,
      canGoBack,
      canGoForward,
      backTarget,
      forwardTarget,
      handleGoBack,
      handleGoForward,
      handleUnitChange,
      handleNavigate,
    }),
    [
      doc.title,
        displayType,
      doc.totalUnits,
      currentUnit,
      currentUnitLabel,
      navigationRequest,
      canGoBack,
      canGoForward,
      backTarget,
      forwardTarget,
      handleGoBack,
      handleGoForward,
      handleUnitChange,
      handleNavigate,
    ]
  );

  const layoutValue = useMemo<WorkspaceLayoutContextValue>(
    () => ({
      activeTab,
      setActiveTab,
      swapped,
      toggleSwapped,
      studioCollapsed,
      setStudioCollapsed,
      studioPanelRef,
      mobilePane,
      setMobilePane,
      handleToggleStudio,
    }),
    [
      activeTab,
      swapped,
      toggleSwapped,
      studioCollapsed,
      setStudioCollapsed,
      mobilePane,
      handleToggleStudio,
    ]
  );

  return (
    <WorkspaceLayoutContext.Provider value={layoutValue}>
      <WorkspaceReadingContext.Provider value={readingValue}>
        <WorkspaceContext.Provider value={value}>
          {children}
        </WorkspaceContext.Provider>
      </WorkspaceReadingContext.Provider>
    </WorkspaceLayoutContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider");
  }
  return ctx;
}

export function useWorkspaceReading() {
  const ctx = useContext(WorkspaceReadingContext);
  if (!ctx) {
    throw new Error("useWorkspaceReading must be used inside WorkspaceProvider");
  }
  return ctx;
}

export function useWorkspaceLayout() {
  const ctx = useContext(WorkspaceLayoutContext);
  if (!ctx) {
    throw new Error("useWorkspaceLayout must be used inside WorkspaceProvider");
  }
  return ctx;
}
