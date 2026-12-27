"use client";

import {
  createContext, useContext, useState, useCallback, useRef, useMemo,
} from "react";
import { useStudyTime } from "@/shared/useStudyTime";
import { useApp } from "@/components/providers/AppProvider";
import { buildDocumentUnits, getUnitOption } from "@/lib/learning/units";
import type { PendingChatTrigger } from "@/features/chat";
import { useNavigationHistory } from "@/components/viewer/useNavigationHistory";
import type { TocItem } from "@/lib/adapters/types";
import { studyVideoId } from "@/lib/adapters/youtube-url";
import type { DocumentDetail } from "@/contracts";
import { useWorkspaceAnnotations } from "./hooks/useWorkspaceAnnotations";
import { useWorkspaceStudyActions } from "./hooks/useWorkspaceStudyActions";
import type {
  QuickCardInstance, WorkspaceContextValue, WorkspaceLayoutContextValue,
  WorkspaceProviderProps, WorkspaceReadingContextValue,
} from "./workspace-types";
import { useStudyProgress } from "./useStudyProgress";
import {
  useDocumentMastery,
  useWorkspaceLayoutPrefs,
  useWorkspaceNavigation,
} from "./workspace-storeHelpers";

export type {
  QuickCardInstance,
  WorkspaceContextValue,
  WorkspaceLayoutContextValue,
  WorkspaceProviderProps,
  WorkspaceReadingContextValue,
};

const EMPTY_COMPLETED_UNITS: number[] = [];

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

  const layoutPrefs = useWorkspaceLayoutPrefs(initialTab, initialOpenNoteId);
  const [pendingChatTrigger, setPendingChatTrigger] =
    useState<PendingChatTrigger | null>(null);
  const clearPendingChatTrigger = useCallback(
    () => setPendingChatTrigger(null),
    []
  );

  const units = useMemo(() => buildDocumentUnits(doc, locale), [doc, locale]);
  const currentUnitLabel = useMemo(
    () => getUnitOption(units, currentUnit, doc.fileType, locale).displayLabel,
    [units, currentUnit, doc.fileType, locale]
  );

  const annotations = useWorkspaceAnnotations({
    docId: doc.id,
    initialHighlights,
    initialBookmarks,
    openStudioPanel: layoutPrefs.openStudioPanel,
    setActiveTab: layoutPrefs.setActiveTab,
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
    openStudioPanel: layoutPrefs.openStudioPanel,
    setActiveTab: layoutPrefs.setActiveTab,
    setPendingChatTrigger,
  });

  const mastery = useDocumentMastery(doc.id);
  useStudyTime(doc.id);

  const {
    handleUnitChange,
    handleToggleUnitCompleted,
    handleSetDocumentLearningMode,
  } = useStudyProgress({ doc, setDoc, setCurrentUnit, currentUnitRef });

  const handleTocChange = useCallback((nextToc: TocItem[]) => {
    setDoc((prev) => ({ ...prev, toc: nextToc }));
  }, []);

  const navigation = useWorkspaceNavigation({
    initialUnit,
    initialTab,
    initialOpenNoteId,
    currentUnitRef,
    setCurrentUnit,
    setActiveTab: layoutPrefs.setActiveTab,
    setMobilePane: layoutPrefs.setMobilePane,
    setOpenNoteId: studyActions.setOpenNoteId,
    handleUnitChange,
    recordJump,
    goBack,
    goForward,
  });

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      doc,
      units,
      currentUnit,
      currentUnitLabel,
      activeTab: layoutPrefs.activeTab,
      setActiveTab: layoutPrefs.setActiveTab,
      swapped: layoutPrefs.swapped,
      toggleSwapped: layoutPrefs.toggleSwapped,
      studioCollapsed: layoutPrefs.studioCollapsed,
      setStudioCollapsed: layoutPrefs.setStudioCollapsed,
      studioPanelRef: layoutPrefs.studioPanelRef,
      mobilePane: layoutPrefs.mobilePane,
      setMobilePane: layoutPrefs.setMobilePane,
      handleToggleStudio: layoutPrefs.handleToggleStudio,
      canGoBack,
      canGoForward,
      backTarget,
      forwardTarget,
      pendingChatTrigger,
      clearPendingChatTrigger,
      handleUnitChange,
      handleTocChange,
      ...mastery,
      ...navigation,
      ...annotations,
      ...studyActions,
    }),
    [
      doc,
      units,
      currentUnit,
      currentUnitLabel,
      layoutPrefs,
      canGoBack,
      canGoForward,
      backTarget,
      forwardTarget,
      pendingChatTrigger,
      clearPendingChatTrigger,
      handleUnitChange,
      handleTocChange,
      mastery,
      navigation,
      annotations,
      studyActions,
    ]
  );

  const displayType = studyVideoId(doc) ? "YouTube" : doc.fileType;
  const completedUnits = doc.completedUnits ?? EMPTY_COMPLETED_UNITS;
  const documentLearningMode = doc.learningMode ?? null;
  const readingValue = useMemo<WorkspaceReadingContextValue>(
    () => ({
      docTitle: doc.title,
      docFileType: displayType,
      totalUnits: doc.totalUnits,
      currentUnit,
      currentUnitLabel,
      completedUnits,
      documentLearningMode,
      navigationRequest: navigation.navigationRequest,
      canGoBack,
      canGoForward,
      backTarget,
      forwardTarget,
      handleGoBack: navigation.handleGoBack,
      handleGoForward: navigation.handleGoForward,
      handleUnitChange,
      handleToggleUnitCompleted,
      handleSetDocumentLearningMode,
      handleNavigate: navigation.handleNavigate,
    }),
    [
      doc.title,
      displayType,
      doc.totalUnits,
      currentUnit,
      currentUnitLabel,
      completedUnits,
      documentLearningMode,
      navigation,
      canGoBack,
      canGoForward,
      backTarget,
      forwardTarget,
      handleUnitChange,
      handleToggleUnitCompleted,
      handleSetDocumentLearningMode,
    ]
  );

  const layoutValue = useMemo<WorkspaceLayoutContextValue>(
    () => ({
      activeTab: layoutPrefs.activeTab,
      setActiveTab: layoutPrefs.setActiveTab,
      swapped: layoutPrefs.swapped,
      toggleSwapped: layoutPrefs.toggleSwapped,
      studioCollapsed: layoutPrefs.studioCollapsed,
      setStudioCollapsed: layoutPrefs.setStudioCollapsed,
      studioPanelRef: layoutPrefs.studioPanelRef,
      mobilePane: layoutPrefs.mobilePane,
      setMobilePane: layoutPrefs.setMobilePane,
      handleToggleStudio: layoutPrefs.handleToggleStudio,
    }),
    [layoutPrefs]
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
