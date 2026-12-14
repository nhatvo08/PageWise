"use client";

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
import { useApp } from "@/components/providers/AppProvider";
import { buildDocumentUnits, getUnitOption, type UnitOption } from "@/lib/learning/units";
import type { PendingChatTrigger } from "@/components/studio/AIChatPanel";
import type { QuickCardAction } from "@/components/viewer/SelectionQuickCard";
import type { PrefillFlashcard } from "@/components/studio/FlashcardsPanel";
import type { QuizExternalTrigger } from "@/components/studio/QuizPanel";
import type {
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
  pendingChatTrigger: PendingChatTrigger | null;
  quickCardState: { selection: TextSelectionInfo; action: QuickCardAction } | null;
  closeQuickCard: () => void;
  editingHighlightId: string | null;
  clearEditingHighlight: () => void;
  quickCaptureNonce: number;
  quickCaptureUnit: number | null;
  openNoteId: string | null;
  clearOpenNote: () => void;
  prefillFlashcard: PrefillFlashcard | null;
  quizExternalTrigger: QuizExternalTrigger | null;
  flashcardReviewNonce: number;
  weakSpotCount: number;
  setWeakSpotCount: (count: number) => void;
  loadHighlights: () => Promise<void>;
  loadNotes: () => Promise<void>;
  handleUnitChange: (unitIndex: number) => void;
  handleNavigate: (unitIndex: number, snippet?: string) => void;
  handleToggleStudio: () => void;
  handleCreateHighlight: (
    selection: TextSelectionInfo,
    color: HighlightColor,
    openNote: boolean
  ) => Promise<void>;
  handleQuickAiAction: (selection: TextSelectionInfo, action: QuickAiAction) => void;
  handleContinueQuickCardInChat: (selection: TextSelectionInfo, prompt: string) => void;
  handleAskTutorDeep: (prompt: string, unitIndex: number) => void;
  handleLaunchRemedialQuiz: (unitIndex?: number) => void;
  handleStartFlashcardReview: () => void;
  handleCreateFlashcardFromText: (
    front: string,
    back: string,
    unitIndex: number
  ) => void;
  handleCreateFlashcardFromHighlight: (hl: HighlightItem) => void;
  handleCreateFlashcardFromNote: (note: NoteItem) => void;
  handleQuickNoteForUnit: (unitIndex: number) => void;
  handleSaveToNote: (payload: {
    title: string;
    content: string;
    unitIndex: number | null;
    sourceType: NoteSourceType;
  }) => Promise<NoteItem | null>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({
  initialDocument,
  initialHighlights = [],
  initialNotes = [],
  initialUnit,
  initialTab,
  initialOpenNoteId = null,
  children,
}: WorkspaceProviderProps) {
  const { locale } = useApp();
  const studioPanelRef = useRef<ImperativePanelHandle | null>(null);

  const [doc] = useState<DocumentDetail>(initialDocument);
  const [currentUnit, setCurrentUnit] = useState<number>(
    initialUnit || initialDocument.currentUnit || 1
  );
  const [highlights, setHighlights] =
    useState<HighlightItem[]>(initialHighlights);
  const [notes, setNotes] = useState<NoteItem[]>(initialNotes);
  const [activeTab, setActiveTab] = useState<StudioTab>(
    initialTab || (initialOpenNoteId ? "notes" : "chat")
  );
  const [swapped, setSwapped] = useState(false);
  const [studioCollapsed, setStudioCollapsed] = useState(false);
  const [mobilePane, setMobilePane] = useState<"reader" | "studio">(
    initialOpenNoteId ? "studio" : "reader"
  );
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
  const [weakSpotCount, setWeakSpotCount] = useState(0);

  // Initial weak spot count for Coach tab badge
  useEffect(() => {
    fetch(`/api/learning/mastery?documentId=${doc.id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (typeof data?.mastery?.weakSpotCount === "number") {
          setWeakSpotCount(data.mastery.weakSpotCount);
        }
      })
      .catch(() => {});
  }, [doc.id]);

  // Reading session heartbeat every 30s while visible
  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      fetch("/api/reading-logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: doc.id,
          deltaSeconds: 30,
          unitsRead: 0,
        }),
      }).catch(() => {});
    }, 30000);
    return () => clearInterval(interval);
  }, [doc.id]);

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

  const progressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleUnitChange = useCallback(
    (unitIndex: number) => {
      setCurrentUnit((prev) => {
        if (prev === unitIndex) return prev;
        if (progressTimerRef.current) clearTimeout(progressTimerRef.current);
        progressTimerRef.current = setTimeout(() => {
          fetch(`/api/documents/${doc.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ currentUnit: unitIndex }),
          }).catch(() => {});
        }, 900);
        return unitIndex;
      });
    },
    [doc.id]
  );

  const handleNavigate = useCallback((unitIndex: number, snippet?: string) => {
    setCurrentUnit(unitIndex);
    setNavigationRequest({ unitIndex, snippet, nonce: Date.now() });
    setMobilePane("reader");
  }, []);

  const openStudioPanel = useCallback(() => {
    if (studioCollapsed) {
      studioPanelRef.current?.expand();
      setStudioCollapsed(false);
    }
    setMobilePane("studio");
  }, [studioCollapsed]);

  const handleToggleStudio = useCallback(() => {
    if (studioCollapsed) {
      studioPanelRef.current?.expand();
      setStudioCollapsed(false);
    } else {
      studioPanelRef.current?.collapse();
      setStudioCollapsed(true);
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

  const handleAskTutorDeep = useCallback(
    (prompt: string, unitIndex: number) => {
      openStudioPanel();
      setActiveTab("chat");
      setPendingChatTrigger({
        customPrompt: prompt,
        overrideScope: "unit",
        unitIndex,
        nonce: Date.now(),
      });
    },
    [openStudioPanel]
  );

  const handleLaunchRemedialQuiz = useCallback(
    (unitIndex?: number) => {
      openStudioPanel();
      setActiveTab("quiz");
      setQuizExternalTrigger(
        unitIndex
          ? {
              scope: "unit",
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

  // Quick Capture shortcut: Alt+N
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === "n") {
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

  const handleSaveToNote = useCallback(
    async (payload: {
      title: string;
      content: string;
      unitIndex: number | null;
      sourceType: NoteSourceType;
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

  const handleCreateFlashcardFromHighlight = useCallback(
    (hl: HighlightItem) =>
      handleCreateFlashcardFromText(
        hl.note || `Ý chính từ ${hl.unitLabel}:`,
        hl.selectedText,
        hl.unitIndex
      ),
    [handleCreateFlashcardFromText]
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

  const toggleSwapped = useCallback(() => setSwapped((s) => !s), []);
  const closeQuickCard = useCallback(() => setQuickCardState(null), []);
  const clearEditingHighlight = useCallback(
    () => setEditingHighlightId(null),
    []
  );
  const clearOpenNote = useCallback(() => setOpenNoteId(null), []);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      doc,
      units,
      currentUnit,
      currentUnitLabel,
      noteCountsByUnit,
      highlights,
      setHighlights,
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
      pendingChatTrigger,
      quickCardState,
      closeQuickCard,
      editingHighlightId,
      clearEditingHighlight,
      quickCaptureNonce,
      quickCaptureUnit,
      openNoteId,
      clearOpenNote,
      prefillFlashcard,
      quizExternalTrigger,
      flashcardReviewNonce,
      weakSpotCount,
      setWeakSpotCount,
      loadHighlights,
      loadNotes,
      handleUnitChange,
      handleNavigate,
      handleToggleStudio,
      handleCreateHighlight,
      handleQuickAiAction,
      handleContinueQuickCardInChat,
      handleAskTutorDeep,
      handleLaunchRemedialQuiz,
      handleStartFlashcardReview,
      handleCreateFlashcardFromText,
      handleCreateFlashcardFromHighlight,
      handleCreateFlashcardFromNote,
      handleQuickNoteForUnit,
      handleSaveToNote,
    }),
    [
      doc,
      units,
      currentUnit,
      currentUnitLabel,
      noteCountsByUnit,
      highlights,
      notes,
      activeTab,
      swapped,
      toggleSwapped,
      studioCollapsed,
      mobilePane,
      navigationRequest,
      pendingChatTrigger,
      quickCardState,
      closeQuickCard,
      editingHighlightId,
      clearEditingHighlight,
      quickCaptureNonce,
      quickCaptureUnit,
      openNoteId,
      clearOpenNote,
      prefillFlashcard,
      quizExternalTrigger,
      flashcardReviewNonce,
      weakSpotCount,
      loadHighlights,
      loadNotes,
      handleUnitChange,
      handleNavigate,
      handleToggleStudio,
      handleCreateHighlight,
      handleQuickAiAction,
      handleContinueQuickCardInChat,
      handleAskTutorDeep,
      handleLaunchRemedialQuiz,
      handleStartFlashcardReview,
      handleCreateFlashcardFromText,
      handleCreateFlashcardFromHighlight,
      handleCreateFlashcardFromNote,
      handleQuickNoteForUnit,
      handleSaveToNote,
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
