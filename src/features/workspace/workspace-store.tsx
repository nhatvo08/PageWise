"use client";

import { onVaultChange } from "@/features/notes";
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
import { buildDocumentUnits, getUnitOption, type UnitOption } from "@/lib/learning/units";
import type { PendingChatTrigger } from "@/features/chat";
import type { QuickCardAction } from "@/components/viewer/SelectionQuickCard";
import type { HighlightAnchorRect } from "@/components/viewer/HighlightPopover";
import {
  useNavigationHistory,
  type NavigationHistoryEntry,
} from "@/components/viewer/useNavigationHistory";
import {
  createBookmarkApi,
  deleteBookmarkApi,
  updateBookmarkApi,
} from "@/features/bookmarks";
import type { PrefillFlashcard } from "@/features/flashcards";
import type { QuizExternalTrigger } from "@/features/quiz";
import type { VisionCaptureRequest } from "@/features/vision";
import type { TocItem } from "@/lib/adapters/types";
import type { MasteryStatus } from "@/lib/learning/mastery";
import type {
  BookmarkItem,
  DocumentDetail,
  HighlightColor,
  HighlightItem,
  NavigationRequest,
  NoteItem,
  NoteSourceType,
  QuickAiAction,
  StudioTab,
  TextSelectionInfo,
} from "@/contracts";

export interface WorkspaceProviderProps {
  initialDocument: DocumentDetail;
  initialHighlights?: HighlightItem[];
  initialNotes?: NoteItem[];
  initialBookmarks?: BookmarkItem[];
  initialUnit?: number;
  initialTab?: StudioTab;
  initialOpenNoteId?: string | null;
  children: React.ReactNode;
}

export interface WorkspaceContextValue {
  doc: DocumentDetail;
  units: UnitOption[];
  currentUnit: number;
  currentUnitLabel: string;
  noteCountsByUnit: Map<number, number>;
  highlights: HighlightItem[];
  setHighlights: React.Dispatch<React.SetStateAction<HighlightItem[]>>;
  bookmarks: BookmarkItem[];
  notes: NoteItem[];
  setNotes: React.Dispatch<React.SetStateAction<NoteItem[]>>;
  activeTab: StudioTab;
  setActiveTab: (tab: StudioTab) => void;
  swapped: boolean;
  toggleSwapped: () => void;
  studioCollapsed: boolean;
  setStudioCollapsed: (collapsed: boolean) => void;
  studioPanelRef: React.RefObject<ImperativePanelHandle | null>;
  mobilePane: "reader" | "studio";
  setMobilePane: (pane: "reader" | "studio") => void;
  navigationRequest: NavigationRequest | null;
  canGoBack: boolean;
  canGoForward: boolean;
  backTarget: NavigationHistoryEntry | null;
  forwardTarget: NavigationHistoryEntry | null;
  handleGoBack: () => void;
  handleGoForward: () => void;
  inspectedHighlight: { item: HighlightItem; rect: HighlightAnchorRect } | null;
  handleInspectHighlight: (item: HighlightItem, rect: HighlightAnchorRect) => void;
  closeInspectedHighlight: () => void;
  handleUpdateHighlight: (
    id: string,
    patch: { color?: HighlightColor; note?: string }
  ) => Promise<void>;
  handleDeleteHighlight: (id: string) => Promise<void>;
  handleAskAiFromHighlight: (item: HighlightItem) => void;
  handleCreateBookmark: (payload: {
    unitIndex: number;
    unitLabel: string;
    title: string;
    note?: string;
  }) => Promise<BookmarkItem | null>;
  handleUpdateBookmark: (
    id: string,
    patch: { title?: string; note?: string }
  ) => Promise<BookmarkItem | null>;
  handleDeleteBookmark: (id: string) => Promise<void>;
  pendingChatTrigger: PendingChatTrigger | null;
  clearPendingChatTrigger: () => void;
  quickCardState: { selection: TextSelectionInfo; action: QuickCardAction } | null;
  closeQuickCard: () => void;
  visionCapture: VisionCaptureRequest | null;
  openVisionCapture: (capture: VisionCaptureRequest) => void;
  closeVisionCapture: () => void;
  handleContinueVisionInChat: (payload: {
    imageDataUrl: string;
    prompt: string;
    unitIndex: number;
  }) => void;
  editingHighlightId: string | null;
  clearEditingHighlight: () => void;
  quickCaptureNonce: number;
  quickCaptureUnit: number | null;
  openNoteId: string | null;
  clearOpenNote: () => void;
  prefillFlashcard: PrefillFlashcard | null;
  clearPrefillFlashcard: () => void;
  quizExternalTrigger: QuizExternalTrigger | null;
  clearQuizExternalTrigger: () => void;
  flashcardReviewNonce: number;
  flashcardsRefreshKey: number;
  bumpFlashcardsRefresh: () => void;
  weakSpotCount: number;
  setWeakSpotCount: (count: number) => void;
  unitMasteryMap: Map<
    number,
    { status: MasteryStatus; masteryScore: number | null }
  >;
  refreshWeakSpotCount: () => Promise<void>;
  loadHighlights: () => Promise<void>;
  loadNotes: () => Promise<void>;
  handleUnitChange: (unitIndex: number) => void;
  handleTocChange: (nextToc: TocItem[]) => void;
  handleNavigate: (
    unitIndex: number,
    snippet?: string,
    opts?: {
      highlightId?: string;
      matchOccurrenceIndex?: number;
      recordHistory?: boolean;
    }
  ) => void;
  handleToggleStudio: () => void;
  handleCreateHighlight: (
    selection: TextSelectionInfo,
    color: HighlightColor,
    openNote: boolean
  ) => Promise<void>;
  handleSelectHighlight: (item: HighlightItem) => void;
  handleQuickAiAction: (selection: TextSelectionInfo, action: QuickAiAction) => void;
  handleContinueQuickCardInChat: (selection: TextSelectionInfo, prompt: string) => void;
  handleAskTutorDeep: (
    prompt: string,
    unitIndex: number,
    overrideScope?: "unit" | "book"
  ) => void;
  handleLaunchRemedialQuiz: (unitIndex?: number, remedial?: boolean) => void;
  handleStartFlashcardReview: () => void;
  handleCreateFlashcardFromText: (
    front: string,
    back: string,
    unitIndex: number
  ) => void;
  handleCreateFlashcardFromHighlight: (hl: HighlightItem) => void;
  handleCreateFlashcardFromNote: (note: NoteItem) => void;
  handleQuickNoteForUnit: (unitIndex: number) => void;
  handleOpenNotesForUnit: (unitIndex: number) => void;
  handleOpenNoteById: (noteId: string) => void;
  handleSaveToNote: (payload: {
    title: string;
    content: string;
    unitIndex: number | null;
    sourceType: NoteSourceType;
    tags?: string[];
    properties?: Record<string, string>;
  }) => Promise<NoteItem | null>;
  handleAppendToNote: (payload: {
    noteId: string;
    content: string;
    tags?: string[];
    properties?: Record<string, string>;
  }) => Promise<NoteItem | null>;
  registerPageCapture: (fn: (() => Promise<string | null>) | null) => void;
  captureCurrentPageSnapshot: () => Promise<string | null>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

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
  const [highlights, setHighlights] =
    useState<HighlightItem[]>(initialHighlights);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(initialBookmarks);
  const [notes, setNotes] = useState<NoteItem[]>(initialNotes);
  const [inspectedHighlightState, setInspectedHighlightState] = useState<{
    id: string;
    rect: HighlightAnchorRect;
  } | null>(null);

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

  // Hydrate persisted reader workspace preferences once on client mount (SSR-safe)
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

  // Persist activeTab whenever the user switches tabs after initial hydration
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
  const [quickCardState, setQuickCardState] = useState<{
    selection: TextSelectionInfo;
    action: QuickCardAction;
  } | null>(null);
  const [visionCapture, setVisionCapture] =
    useState<VisionCaptureRequest | null>(null);
  const [editingHighlightId, setEditingHighlightId] = useState<string | null>(
    null
  );
  const [quickCaptureNonce, setQuickCaptureNonce] = useState(0);
  const [quickCaptureUnit, setQuickCaptureUnit] = useState<number | null>(null);
  const [openNoteId, setOpenNoteId] = useState<string | null>(
    initialOpenNoteId
  );
  const [prefillFlashcard, setPrefillFlashcard] =
    useState<PrefillFlashcard | null>(null);
  const [quizExternalTrigger, setQuizExternalTrigger] =
    useState<QuizExternalTrigger | null>(null);
  const [flashcardReviewNonce, setFlashcardReviewNonce] = useState(0);
  const [flashcardsRefreshKey, setFlashcardsRefreshKey] = useState(0);
  const [weakSpotCount, setWeakSpotCount] = useState(0);
  const [unitMasteryMap, setUnitMasteryMap] = useState<
    Map<number, { status: MasteryStatus; masteryScore: number | null }>
  >(() => new Map());

  // Sync URL-driven props when navigating query params on the same /reader/[id] route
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
  }, [initialUnit, initialTab, initialOpenNoteId]);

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

  // Initial weak spot count for Coach tab badge
  useEffect(() => {
    void refreshWeakSpotCount();
  }, [refreshWeakSpotCount]);

  useStudyTime(doc.id);

  const units = useMemo(() => buildDocumentUnits(doc, locale), [doc, locale]);
  const currentUnitLabel = useMemo(
    () => getUnitOption(units, currentUnit, doc.fileType, locale).displayLabel,
    [units, currentUnit, doc.fileType, locale]
  );

  const noteCountsByUnit = useMemo(() => {
    const map = new Map<number, number>();
    for (const n of notes) {
      if (n.unitIndex !== null) {
        map.set(n.unitIndex, (map.get(n.unitIndex) || 0) + 1);
      }
    }
    return map;
  }, [notes]);

  const loadHighlights = useCallback(async () => {
    const res = await fetch(`/api/highlights?documentId=${doc.id}`);
    if (res.ok) {
      const data = await res.json();
      setHighlights(data.highlights || []);
    }
  }, [doc.id]);

  const loadNotes = useCallback(async () => {
    const res = await fetch(`/api/notes?documentId=${doc.id}`);
    if (res.ok) {
      const data = await res.json();
      setNotes(data.notes || []);
    }
  }, [doc.id]);

  useEffect(() => onVaultChange(() => void loadNotes()), [loadNotes]);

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
        if (progressTimerRef.current) clearTimeout(progressTimerRef.current);
        pendingUnitPersistRef.current = unitIndex;
        progressTimerRef.current = setTimeout(() => {
          persistCurrentUnit(unitIndex);
        }, 900);
        return unitIndex;
      });
    },
    [persistCurrentUnit]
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

  const handleCreateHighlight = useCallback(
    async (
      selection: TextSelectionInfo,
      color: HighlightColor,
      openNote: boolean
    ) => {
      const res = await fetch("/api/highlights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: doc.id,
          color,
          selectedText: selection.text,
          unitIndex: selection.unitIndex,
          unitLabel: selection.unitLabel,
          locatorJson: selection.locator
            ? JSON.stringify(selection.locator)
            : "{}",
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.highlight) {
          setHighlights((prev) => [data.highlight, ...prev]);
          if (openNote) {
            setEditingHighlightId(data.highlight.id);
            setActiveTab("notes");
            openStudioPanel();
          }
        }
      }
    },
    [doc.id, openStudioPanel]
  );

  const handleSelectHighlight = useCallback(
    (item: HighlightItem) => {
      setEditingHighlightId(item.id);
      setActiveTab("notes");
      openStudioPanel();
    },
    [openStudioPanel]
  );

  const handleInspectHighlight = useCallback(
    (item: HighlightItem, rect: HighlightAnchorRect) => {
      setInspectedHighlightState({ id: item.id, rect });
    },
    []
  );

  const closeInspectedHighlight = useCallback(() => {
    setInspectedHighlightState(null);
  }, []);

  const inspectedHighlight = useMemo(() => {
    if (!inspectedHighlightState) return null;
    const found = highlights.find((h) => h.id === inspectedHighlightState.id);
    if (!found) return null;
    return { item: found, rect: inspectedHighlightState.rect };
  }, [inspectedHighlightState, highlights]);

  const handleUpdateHighlight = useCallback(
    async (id: string, patch: { color?: HighlightColor; note?: string }) => {
      const res = await fetch(`/api/highlights/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      const updatedFromServer = data.highlight as HighlightItem | undefined;
      setHighlights((prev) =>
        prev.map((h) => {
          if (h.id !== id) return h;
          if (updatedFromServer) {
            return {
              ...updatedFromServer,
              color: updatedFromServer.color as HighlightColor,
            };
          }
          return {
            ...h,
            ...(patch.color !== undefined ? { color: patch.color } : {}),
            ...(patch.note !== undefined ? { note: patch.note } : {}),
            updatedAt: Date.now(),
          };
        })
      );
    },
    []
  );

  const handleDeleteHighlight = useCallback(async (id: string) => {
    const res = await fetch(`/api/highlights/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) return;
    setHighlights((prev) => prev.filter((h) => h.id !== id));
    setInspectedHighlightState((prev) => (prev?.id === id ? null : prev));
  }, []);

  const handleAskAiFromHighlight = useCallback(
    (item: HighlightItem) => {
      openStudioPanel();
      setActiveTab("chat");
      setPendingChatTrigger({
        selection: {
          text: item.selectedText,
          unitIndex: item.unitIndex,
          unitLabel: item.unitLabel,
          rect: { top: 0, left: 0, width: 0, height: 0 },
        },
        action: "ask",
        nonce: Date.now(),
      });
    },
    [openStudioPanel]
  );

  const handleCreateBookmark = useCallback(
    async (payload: {
      unitIndex: number;
      unitLabel: string;
      title: string;
      note?: string;
    }): Promise<BookmarkItem | null> => {
      try {
        const created = await createBookmarkApi({
          documentId: doc.id,
          unitIndex: payload.unitIndex,
          unitLabel: payload.unitLabel,
          title: payload.title,
          note: payload.note ?? "",
        });
        setBookmarks((prev) => {
          const filtered = prev.filter((b) => b.id !== created.id);
          return [...filtered, created].sort(
            (a, b) => a.unitIndex - b.unitIndex || b.createdAt - a.createdAt
          );
        });
        return created;
      } catch {
        return null;
      }
    },
    [doc.id]
  );

  const handleUpdateBookmark = useCallback(
    async (
      id: string,
      patch: { title?: string; note?: string }
    ): Promise<BookmarkItem | null> => {
      try {
        const updated = await updateBookmarkApi(id, patch);
        setBookmarks((prev) =>
          prev.map((b) => (b.id === updated.id ? updated : b))
        );
        return updated;
      } catch {
        return null;
      }
    },
    []
  );

  const handleDeleteBookmark = useCallback(async (id: string) => {
    try {
      await deleteBookmarkApi(id);
      setBookmarks((prev) => prev.filter((b) => b.id !== id));
    } catch {
      // ignore transient failure
    }
  }, []);

  const handleQuickAiAction = useCallback(
    (selection: TextSelectionInfo, action: QuickAiAction) => {
      if (action === "ask") {
        openStudioPanel();
        setActiveTab("chat");
        setPendingChatTrigger({ selection, action, nonce: Date.now() });
        return;
      }
      setQuickCardState({ selection, action });
    },
    [openStudioPanel]
  );

  const handleContinueQuickCardInChat = useCallback(
    (selection: TextSelectionInfo, prompt: string) => {
      openStudioPanel();
      setActiveTab("chat");
      setPendingChatTrigger({
        selection,
        customPrompt: prompt,
        overrideScope: "selection",
        unitIndex: selection.unitIndex,
        nonce: Date.now(),
      });
    },
    [openStudioPanel]
  );

  const openVisionCapture = useCallback((capture: VisionCaptureRequest) => {
    setVisionCapture(capture);
  }, []);

  const closeVisionCapture = useCallback(() => {
    setVisionCapture(null);
  }, []);

  const handleContinueVisionInChat = useCallback(
    (payload: { imageDataUrl: string; prompt: string; unitIndex: number }) => {
      openStudioPanel();
      setActiveTab("chat");
      setPendingChatTrigger({
        customPrompt: payload.prompt,
        imageDataUrl: payload.imageDataUrl,
        overrideScope: "unit",
        unitIndex: payload.unitIndex,
        nonce: Date.now(),
      });
    },
    [openStudioPanel]
  );

  const handleAskTutorDeep = useCallback(
    (
      prompt: string,
      unitIndex: number,
      overrideScope: "unit" | "book" = "unit"
    ) => {
      openStudioPanel();
      setActiveTab("chat");
      setPendingChatTrigger({
        customPrompt: prompt,
        overrideScope,
        unitIndex,
        nonce: Date.now(),
      });
    },
    [openStudioPanel]
  );

  const handleLaunchRemedialQuiz = useCallback(
    (unitIndex?: number, remedial = false) => {
      openStudioPanel();
      setActiveTab("quiz");
      setQuizExternalTrigger(
        unitIndex
          ? {
              scope: "unit",
              remedial,
              startUnit: unitIndex,
              endUnit: unitIndex,
              bloomLevel: "apply",
              autoGenerate: true,
              nonce: Date.now(),
            }
          : {
              scope: "mistakes",
              bloomLevel: "apply",
              autoGenerate: true,
              nonce: Date.now(),
            }
      );
    },
    [openStudioPanel]
  );

  const handleStartFlashcardReview = useCallback(() => {
    openStudioPanel();
    setActiveTab("flashcards");
    setFlashcardReviewNonce((n) => n + 1);
  }, [openStudioPanel]);

  const handleCreateFlashcardFromText = useCallback(
    (front: string, back: string, unitIndex: number) => {
      setPrefillFlashcard({ front, back, unitIndex, nonce: Date.now() });
      setActiveTab("flashcards");
      openStudioPanel();
    },
    [openStudioPanel]
  );

  const handleQuickNoteForUnit = useCallback(
    (unitIndex: number) => {
      openStudioPanel();
      setActiveTab("notes");
      setQuickCaptureUnit(unitIndex);
      setQuickCaptureNonce((n) => n + 1);
    },
    [openStudioPanel]
  );

  // Opens an existing note for the unit if one exists (e.g. Feynman check),
  // otherwise falls back to quick-creating a note anchored to that unit.
  const handleOpenNotesForUnit = useCallback(
    (unitIndex: number) => {
      openStudioPanel();
      setActiveTab("notes");
      const existing = notes.find((n) => n.unitIndex === unitIndex);
      if (existing) {
        setOpenNoteId(existing.id);
      } else {
        setQuickCaptureUnit(unitIndex);
        setQuickCaptureNonce((n) => n + 1);
      }
    },
    [notes, openStudioPanel]
  );

  // Quick Capture shortcut: Alt+N (ignores IME composition and macOS Option+N dead-key typing)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.key === "Dead") return;
      if (
        e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        e.key.toLowerCase() === "n"
      ) {
        const target = e.target as HTMLElement | null;
        const isEditable =
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable);
        // Avoid hijacking Option+N inside text fields on macOS or mid-edit inside NoteEditor
        if (isEditable) return;
        e.preventDefault();
        openStudioPanel();
        setActiveTab("notes");
        setQuickCaptureUnit(currentUnit);
        setQuickCaptureNonce((n) => n + 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openStudioPanel, currentUnit]);

  const handleOpenNoteById = useCallback(
    (noteId: string) => {
      openStudioPanel();
      setActiveTab("notes");
      setOpenNoteId(noteId);
    },
    [openStudioPanel]
  );

  const handleSaveToNote = useCallback(
    async (payload: {
      title: string;
      content: string;
      unitIndex: number | null;
      sourceType: NoteSourceType;
      tags?: string[];
      properties?: Record<string, string>;
    }): Promise<NoteItem | null> => {
      const targetUnit = payload.unitIndex;
      const unitLabel =
        targetUnit !== null
          ? getUnitOption(units, targetUnit, doc.fileType, locale).displayLabel
          : "";

      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: doc.id,
          title: payload.title,
          content: payload.content,
          category: payload.sourceType === "summary" ? "key_idea" : "general",
          tags: payload.tags,
          properties: payload.properties,
          unitIndex: targetUnit,
          unitLabel,
          sourceType: payload.sourceType,
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data.note) {
        setNotes((prev) => [data.note, ...prev]);
        return data.note as NoteItem;
      }
      return null;
    },
    [doc.id, doc.fileType, locale, units]
  );

  const handleAppendToNote = useCallback(
    async (payload: {
      noteId: string;
      content: string;
      tags?: string[];
      properties?: Record<string, string>;
    }): Promise<NoteItem | null> => {
      const target = notes.find((n) => n.id === payload.noteId);
      const mergedTags = (() => {
        const base = target?.tags || [];
        const extras = payload.tags || [];
        const seen = new Set(base.map((tg) => tg.toLowerCase()));
        const out = [...base];
        for (const tg of extras) {
          const clean = tg.trim().replace(/^#/, "");
          if (clean && !seen.has(clean.toLowerCase())) {
            seen.add(clean.toLowerCase());
            out.push(clean);
          }
        }
        return out;
      })();

      const mergedProperties = {
        ...(target?.properties || {}),
        ...(payload.properties || {}),
      };

      const res = await fetch(`/api/notes/${payload.noteId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: payload.content,
          tags: mergedTags,
          properties: mergedProperties,
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data.note) {
        const updated = data.note as NoteItem;
        setNotes((prev) =>
          prev.map((n) => (n.id === updated.id ? updated : n))
        );
        return updated;
      }
      return null;
    },
    [notes]
  );

  const handleCreateFlashcardFromHighlight = useCallback(
    (hl: HighlightItem) =>
      handleCreateFlashcardFromText(
        hl.note ||
          (locale === "vi"
            ? `Ý chính từ ${hl.unitLabel}:`
            : `Key idea from ${hl.unitLabel}:`),
        hl.selectedText,
        hl.unitIndex
      ),
    [handleCreateFlashcardFromText, locale]
  );

  const handleCreateFlashcardFromNote = useCallback(
    (note: NoteItem) =>
      handleCreateFlashcardFromText(
        note.title ||
          (locale === "vi"
            ? `Ý chính từ ${note.unitLabel || "ghi chú bài học"}:`
            : `Key concept from ${note.unitLabel || "lesson note"}:`),
        note.content.slice(0, 1500),
        note.unitIndex || currentUnit
      ),
    [handleCreateFlashcardFromText, locale, currentUnit]
  );

  const toggleSwapped = useCallback(() => {
    userToggledSwapRef.current = true;
    setSwapped((prev) => {
      const next = !prev;
      saveReaderPreferences({ swapped: next });
      return next;
    });
  }, []);
  const closeQuickCard = useCallback(() => setQuickCardState(null), []);
  const clearPendingChatTrigger = useCallback(
    () => setPendingChatTrigger(null),
    []
  );
  const clearPrefillFlashcard = useCallback(
    () => setPrefillFlashcard(null),
    []
  );
  const clearQuizExternalTrigger = useCallback(
    () => setQuizExternalTrigger(null),
    []
  );
  const bumpFlashcardsRefresh = useCallback(
    () => setFlashcardsRefreshKey((n) => n + 1),
    []
  );
  const clearEditingHighlight = useCallback(
    () => setEditingHighlightId(null),
    []
  );
  const clearOpenNote = useCallback(() => setOpenNoteId(null), []);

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
      noteCountsByUnit,
      highlights,
      setHighlights,
      bookmarks,
      notes,
      setNotes,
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
      inspectedHighlight,
      handleInspectHighlight,
      closeInspectedHighlight,
      handleUpdateHighlight,
      handleDeleteHighlight,
      handleAskAiFromHighlight,
      handleCreateBookmark,
      handleUpdateBookmark,
      handleDeleteBookmark,
      pendingChatTrigger,
      clearPendingChatTrigger,
      quickCardState,
      closeQuickCard,
      visionCapture,
      openVisionCapture,
      closeVisionCapture,
      handleContinueVisionInChat,
      editingHighlightId,
      clearEditingHighlight,
      quickCaptureNonce,
      quickCaptureUnit,
      openNoteId,
      clearOpenNote,
      prefillFlashcard,
      clearPrefillFlashcard,
      quizExternalTrigger,
      clearQuizExternalTrigger,
      flashcardReviewNonce,
      flashcardsRefreshKey,
      bumpFlashcardsRefresh,
      weakSpotCount,
      setWeakSpotCount,
      unitMasteryMap,
      refreshWeakSpotCount,
      loadHighlights,
      loadNotes,
      handleUnitChange,
      handleTocChange,
      handleNavigate,
      handleToggleStudio,
      handleCreateHighlight,
      handleSelectHighlight,
      handleQuickAiAction,
      handleContinueQuickCardInChat,
      handleAskTutorDeep,
      handleLaunchRemedialQuiz,
      handleStartFlashcardReview,
      handleCreateFlashcardFromText,
      handleCreateFlashcardFromHighlight,
      handleCreateFlashcardFromNote,
      handleQuickNoteForUnit,
      handleOpenNotesForUnit,
      handleOpenNoteById,
      handleSaveToNote,
      handleAppendToNote,
      registerPageCapture,
      captureCurrentPageSnapshot,
    }),
    [
      doc,
      units,
      currentUnit,
      currentUnitLabel,
      noteCountsByUnit,
      highlights,
      bookmarks,
      notes,
      activeTab,
      setActiveTab,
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
      inspectedHighlight,
      handleInspectHighlight,
      closeInspectedHighlight,
      handleUpdateHighlight,
      handleDeleteHighlight,
      handleAskAiFromHighlight,
      handleCreateBookmark,
      handleUpdateBookmark,
      handleDeleteBookmark,
      pendingChatTrigger,
      clearPendingChatTrigger,
      quickCardState,
      closeQuickCard,
      visionCapture,
      openVisionCapture,
      closeVisionCapture,
      handleContinueVisionInChat,
      editingHighlightId,
      clearEditingHighlight,
      quickCaptureNonce,
      quickCaptureUnit,
      openNoteId,
      clearOpenNote,
      prefillFlashcard,
      clearPrefillFlashcard,
      quizExternalTrigger,
      clearQuizExternalTrigger,
      flashcardReviewNonce,
      flashcardsRefreshKey,
      bumpFlashcardsRefresh,
      weakSpotCount,
      unitMasteryMap,
      refreshWeakSpotCount,
      loadHighlights,
      loadNotes,
      handleUnitChange,
      handleTocChange,
      handleNavigate,
      handleToggleStudio,
      handleCreateHighlight,
      handleSelectHighlight,
      handleQuickAiAction,
      handleContinueQuickCardInChat,
      handleAskTutorDeep,
      handleLaunchRemedialQuiz,
      handleStartFlashcardReview,
      handleCreateFlashcardFromText,
      handleCreateFlashcardFromHighlight,
      handleCreateFlashcardFromNote,
      handleQuickNoteForUnit,
      handleOpenNotesForUnit,
      handleOpenNoteById,
      handleSaveToNote,
      handleAppendToNote,
      registerPageCapture,
      captureCurrentPageSnapshot,
    ]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider");
  }
  return ctx;
}
