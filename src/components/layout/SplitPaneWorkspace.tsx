"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  PanelGroup,
  Panel,
  PanelResizeHandle,
  type ImperativePanelHandle,
} from "react-resizable-panels";
import {
  ArrowLeft,
  ArrowLeftRight,
  PanelRightClose,
  PanelRightOpen,
  MessageSquare,
  Highlighter,
  Layers,
  ClipboardCheck,
  Network,
  Target,
  Sun,
  Moon,
  BookOpen,
  Languages,
  Settings,
  GripVertical,
  Loader2,
} from "lucide-react";
import { useApp, type ThemeMode } from "@/components/providers/AppProvider";
import { DocumentViewer } from "@/components/viewer/DocumentViewer";
import {
  buildDocumentUnits,
  getUnitOption,
} from "@/lib/learning/units";
import {
  AIChatPanel,
  type PendingChatTrigger,
} from "@/components/studio/AIChatPanel";
import {
  SelectionQuickCard,
  type QuickCardAction,
} from "@/components/viewer/SelectionQuickCard";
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
  TextSelectionInfo,
} from "@/components/viewer/types";

const TabLoader = () => (
  <div className="flex h-48 items-center justify-center">
    <Loader2
      className="h-5 w-5 animate-spin"
      style={{ color: "var(--accent)" }}
    />
  </div>
);

// Lazy-load secondary Studio tabs (especially Mermaid in MindmapPanel!) on demand
const NotesPanel = dynamic(
  () => import("@/components/studio/NotesPanel").then((m) => m.NotesPanel),
  { ssr: false, loading: TabLoader }
);
const FlashcardsPanel = dynamic(
  () =>
    import("@/components/studio/FlashcardsPanel").then(
      (m) => m.FlashcardsPanel
    ),
  { ssr: false, loading: TabLoader }
);
const QuizPanel = dynamic(
  () => import("@/components/studio/QuizPanel").then((m) => m.QuizPanel),
  { ssr: false, loading: TabLoader }
);
const MindmapPanel = dynamic(
  () => import("@/components/studio/MindmapPanel").then((m) => m.MindmapPanel),
  { ssr: false, loading: TabLoader }
);
const StudyCoachPanel = dynamic(
  () =>
    import("@/components/studio/StudyCoachPanel").then(
      (m) => m.StudyCoachPanel
    ),
  { ssr: false, loading: TabLoader }
);

type StudioTab = "chat" | "notes" | "flashcards" | "quiz" | "mindmap" | "coach";

interface SplitPaneWorkspaceProps {
  initialDocument: DocumentDetail;
  initialHighlights?: HighlightItem[];
  initialNotes?: NoteItem[];
  initialUnit?: number;
  initialTab?: StudioTab;
  initialOpenNoteId?: string | null;
}

const LAYOUT_STORAGE_KEY = "pw_split_layout_v1";

export function SplitPaneWorkspace({
  initialDocument,
  initialHighlights = [],
  initialNotes = [],
  initialUnit,
  initialTab,
  initialOpenNoteId = null,
}: SplitPaneWorkspaceProps) {
  const { theme, setTheme, locale, setLocale, t } = useApp();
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
  const [quickCaptureNonce, setQuickCaptureNonce] = useState<number>(0);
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

  // Fetch initial weak spot count for subtle Coach tab badge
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

  const units = useMemo(() => buildDocumentUnits(doc, locale), [doc, locale]);

  const currentUnitOption = useMemo(
    () => getUnitOption(units, currentUnit, doc.fileType, locale),
    [units, currentUnit, doc.fileType, locale]
  );
  const currentUnitLabel = currentUnitOption.displayLabel;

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

  // Debounced progress persistence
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

  // Reading session heartbeat every 30s while document is visible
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
          // Optimistic instant insert — avoids extra round-trip refetch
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
        setPendingChatTrigger({
          selection,
          action,
          nonce: Date.now(),
        });
        return;
      }

      // Open floating inline AI Quick Card (explain / summarize / translate / AI flashcard)
      setQuickCardState({
        selection,
        action,
      });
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
      setPrefillFlashcard({
        front,
        back,
        unitIndex,
        nonce: Date.now(),
      });
      setActiveTab("flashcards");
      openStudioPanel();
    },
    [openStudioPanel]
  );

  const handleClearEditing = useCallback(() => setEditingHighlightId(null), []);
  const handleClearOpenNote = useCallback(() => setOpenNoteId(null), []);

  const handleQuickNoteForUnit = useCallback(
    (unitIndex: number) => {
      openStudioPanel();
      setActiveTab("notes");
      setQuickCaptureUnit(unitIndex);
      setQuickCaptureNonce((n) => n + 1);
    },
    [openStudioPanel]
  );

  // Quick Capture keyboard shortcut: Alt+N opens a new note attached to current unit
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

  const handleToggleStudio = () => {
    if (studioCollapsed) {
      studioPanelRef.current?.expand();
      setStudioCollapsed(false);
    } else {
      studioPanelRef.current?.collapse();
      setStudioCollapsed(true);
    }
  };

  const cycleTheme = () => {
    const order: ThemeMode[] = ["light", "sepia", "dark"];
    setTheme(order[(order.indexOf(theme) + 1) % order.length]);
  };

  const tabs: {
    key: StudioTab;
    label: string;
    icon: typeof MessageSquare;
    badge?: number;
  }[] = [
    { key: "chat", label: t("tabChat"), icon: MessageSquare },
    {
      key: "notes",
      label: t("tabNotes"),
      icon: Highlighter,
      badge: notes.length + highlights.length || undefined,
    },
    { key: "flashcards", label: t("tabFlashcards"), icon: Layers },
    { key: "quiz", label: t("tabQuiz"), icon: ClipboardCheck },
    { key: "mindmap", label: t("tabMindmap"), icon: Network },
    {
      key: "coach",
      label: t("tabCoach"),
      icon: Target,
      badge: weakSpotCount > 0 ? weakSpotCount : undefined,
    },
  ];

  const readerNode = (
    <DocumentViewer
      document={doc}
      units={units}
      currentUnit={currentUnit}
      highlights={highlights}
      noteCounts={noteCountsByUnit}
      navigationRequest={navigationRequest}
      onUnitChange={handleUnitChange}
      onNavigate={handleNavigate}
      onCreateHighlight={handleCreateHighlight}
      onQuickAiAction={handleQuickAiAction}
      onQuickNoteForUnit={handleQuickNoteForUnit}
    />
  );

  const studioNode = (
    <div
      className="flex h-full flex-col overflow-hidden"
      style={{
        backgroundColor: "var(--bg-primary)",
        contain: "layout style",
      }}
    >
      {/* Studio Tab Bar */}
      <div
        className="flex items-center gap-0.5 overflow-x-auto border-b px-2 py-1.5 shrink-0"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
              style={{
                backgroundColor: active ? "var(--accent-soft)" : "transparent",
                color: active ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className="rounded-full px-1.5 text-[10px] font-bold"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    color: "var(--text-primary)",
                  }}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Studio Panel */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {activeTab === "chat" && (
          <AIChatPanel
            documentId={doc.id}
            currentUnit={currentUnit}
            currentUnitLabel={currentUnitLabel}
            pendingTrigger={pendingChatTrigger}
            onNavigate={handleNavigate}
            onCreateFlashcardFromText={handleCreateFlashcardFromText}
            onSaveToNote={handleSaveToNote}
          />
        )}
        {activeTab === "notes" && (
          <NotesPanel
            documentId={doc.id}
            documentTitle={doc.title}
            units={units}
            currentUnit={currentUnit}
            currentUnitLabel={currentUnitLabel}
            notes={notes}
            highlights={highlights}
            editingHighlightId={editingHighlightId}
            quickCaptureNonce={quickCaptureNonce}
            quickCaptureUnit={quickCaptureUnit}
            openNoteId={openNoteId}
            onClearOpenNote={handleClearOpenNote}
            onClearEditing={handleClearEditing}
            onRefreshHighlights={loadHighlights}
            onRefreshNotes={loadNotes}
            onLocalHighlightsChange={setHighlights}
            onLocalNotesChange={setNotes}
            onNavigate={handleNavigate}
            onCreateFlashcardFromHighlight={handleCreateFlashcardFromHighlight}
            onCreateFlashcardFromNote={handleCreateFlashcardFromNote}
          />
        )}
        {activeTab === "flashcards" && (
          <FlashcardsPanel
            documentId={doc.id}
            currentUnit={currentUnit}
            totalUnits={doc.totalUnits}
            prefill={prefillFlashcard}
            startReviewNonce={flashcardReviewNonce}
            onNavigate={handleNavigate}
            onAskTutor={handleAskTutorDeep}
          />
        )}
        {activeTab === "quiz" && (
          <QuizPanel
            documentId={doc.id}
            currentUnit={currentUnit}
            currentUnitLabel={currentUnitLabel}
            totalUnits={doc.totalUnits}
            externalTrigger={quizExternalTrigger}
            onNavigate={handleNavigate}
            onAskTutor={handleAskTutorDeep}
          />
        )}
        {activeTab === "mindmap" && (
          <MindmapPanel
            documentId={doc.id}
            currentUnit={currentUnit}
            currentUnitLabel={currentUnitLabel}
            onNavigate={handleNavigate}
            onAskTutor={handleAskTutorDeep}
            onSaveToNote={handleSaveToNote}
          />
        )}
        {activeTab === "coach" && (
          <StudyCoachPanel
            documentId={doc.id}
            onNavigate={handleNavigate}
            onLaunchRemedialQuiz={handleLaunchRemedialQuiz}
            onStartFlashcardReview={handleStartFlashcardReview}
            onAskTutor={handleAskTutorDeep}
            onWeakSpotCountChange={setWeakSpotCount}
          />
        )}
      </div>
    </div>
  );

  const progressPct = Math.round(
    (currentUnit / Math.max(1, doc.totalUnits)) * 100
  );

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      {/* Compact Workspace Top Bar */}
      <header
        className="flex h-12 items-center justify-between gap-3 border-b px-3 shrink-0"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            href="/"
            className="flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium shrink-0 hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t("backToLibrary")}</span>
          </Link>

          <div className="min-w-0">
            <h1 className="text-sm font-semibold truncate">{doc.title}</h1>
          </div>

          <span
            className="hidden md:inline-block rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase shrink-0"
            style={{
              backgroundColor: "var(--bg-secondary)",
              color: "var(--text-secondary)",
            }}
          >
            {doc.fileType}
          </span>
          <span
            className="hidden md:inline-block text-[11px] font-mono shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            {progressPct}%
          </span>
        </div>

        {/* Workspace Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div
            className="flex md:hidden rounded-lg border p-0.5 text-xs"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <button
              type="button"
              onClick={() => setMobilePane("reader")}
              className="rounded-md px-2 py-0.5 font-medium"
              style={{
                backgroundColor:
                  mobilePane === "reader" ? "var(--accent)" : "transparent",
                color:
                  mobilePane === "reader"
                    ? "var(--accent-foreground)"
                    : "var(--text-secondary)",
              }}
            >
              Sách
            </button>
            <button
              type="button"
              onClick={() => setMobilePane("studio")}
              className="rounded-md px-2 py-0.5 font-medium"
              style={{
                backgroundColor:
                  mobilePane === "studio" ? "var(--accent)" : "transparent",
                color:
                  mobilePane === "studio"
                    ? "var(--accent-foreground)"
                    : "var(--text-secondary)",
              }}
            >
              AI
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSwapped((s) => !s)}
            className="hidden md:flex items-center justify-center rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={t("swapPanes")}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleToggleStudio}
            className="hidden md:flex items-center justify-center rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={t("toggleStudio")}
          >
            {studioCollapsed ? (
              <PanelRightOpen className="h-3.5 w-3.5" />
            ) : (
              <PanelRightClose className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setLocale(locale === "vi" ? "en" : "vi")}
            className="flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <Languages className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{locale.toUpperCase()}</span>
          </button>

          <button
            type="button"
            onClick={cycleTheme}
            className="flex items-center justify-center rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={`Theme: ${theme}`}
          >
            {theme === "dark" ? (
              <Moon className="h-3.5 w-3.5" />
            ) : theme === "sepia" ? (
              <BookOpen className="h-3.5 w-3.5" />
            ) : (
              <Sun className="h-3.5 w-3.5" />
            )}
          </button>

          <Link
            href="/settings"
            className="flex items-center justify-center rounded-lg border p-1.5 hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={t("navSettings")}
          >
            <Settings className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      {/* Desktop Resizable Split-Pane */}
      <div className="hidden md:flex flex-1 min-h-0">
        <PanelGroup
          key={swapped ? "swapped" : "normal"}
          direction="horizontal"
          autoSaveId={swapped ? undefined : LAYOUT_STORAGE_KEY}
          className="flex-1 min-h-0"
        >
          {!swapped ? (
            <>
              <Panel id="reader" order={1} defaultSize={58} minSize={25}>
                {readerNode}
              </Panel>
              <PanelResizeHandle
                className="w-1.5 flex items-center justify-center cursor-col-resize select-none transition-colors hover:bg-[var(--accent)]"
                style={{ backgroundColor: "var(--border-subtle)" }}
              >
                <GripVertical
                  className="h-4 w-3 pointer-events-none"
                  style={{ color: "var(--text-muted)" }}
                />
              </PanelResizeHandle>
              <Panel
                id="studio"
                order={2}
                ref={studioPanelRef}
                defaultSize={42}
                minSize={22}
                collapsible
                collapsedSize={0}
                onCollapse={() => setStudioCollapsed(true)}
                onExpand={() => setStudioCollapsed(false)}
              >
                {studioNode}
              </Panel>
            </>
          ) : (
            <>
              <Panel
                id="studio"
                order={1}
                ref={studioPanelRef}
                defaultSize={42}
                minSize={22}
                collapsible
                collapsedSize={0}
                onCollapse={() => setStudioCollapsed(true)}
                onExpand={() => setStudioCollapsed(false)}
              >
                {studioNode}
              </Panel>
              <PanelResizeHandle
                className="w-1.5 flex items-center justify-center cursor-col-resize select-none transition-colors hover:bg-[var(--accent)]"
                style={{ backgroundColor: "var(--border-subtle)" }}
              >
                <GripVertical
                  className="h-4 w-3 pointer-events-none"
                  style={{ color: "var(--text-muted)" }}
                />
              </PanelResizeHandle>
              <Panel id="reader" order={2} defaultSize={58} minSize={25}>
                {readerNode}
              </Panel>
            </>
          )}
        </PanelGroup>
      </div>

      {/* Mobile Single-Pane Switcher */}
      <div className="flex md:hidden flex-1 min-h-0 overflow-hidden">
        <div className={mobilePane === "reader" ? "w-full h-full" : "hidden"}>
          {readerNode}
        </div>
        <div className={mobilePane === "studio" ? "w-full h-full" : "hidden"}>
          {studioNode}
        </div>
      </div>
      {/* Floating Inline AI Quick Card on text selection */}
      <SelectionQuickCard
        documentId={doc.id}
        selection={quickCardState?.selection ?? null}
        action={quickCardState?.action ?? null}
        onClose={() => setQuickCardState(null)}
        onContinueInChat={handleContinueQuickCardInChat}
        onSaveToNote={handleSaveToNote}
      />
    </div>
  );
}
