"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw, Sparkles, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import dynamic from "next/dynamic";
import type { WorkspaceUiAction } from "@/features/chat";
import type { StudioTab } from "@/contracts";
import {
  STUDIO_TABS,
  warmStudioTab,
  LazyNotesPanel,
  LazyFlashcardsPanel,
  LazyQuizPanel,
  LazyMindmapPanel,
  LazyStudyCoachPanel,
} from "./tab-registry";
import { useWorkspace } from "./workspace-store";
import { studyVideoId } from "@/lib/adapters/youtube-url";

const AIChatPanel = dynamic(() => import("@/features/chat").then(m => m.AIChatPanel));

export function StudioPane() {
  const { t, locale } = useApp();
  const {
    doc,
    units,
    currentUnit,
    currentUnitLabel,
    notes,
    setNotes,
    highlights,
    setHighlights,
    activeTab,
    setActiveTab,
    pendingChatTrigger,
    clearPendingChatTrigger,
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
    refreshWeakSpotCount,
    loadHighlights,
    loadNotes,
    handleNavigate,
    handleCreateFlashcardFromText,
    handleCreateFlashcardFromHighlight,
    handleCreateFlashcardFromNote,
    handleSaveToNote,
    handleAppendToNote,
    handleCreateBookmark,
    handleOpenNoteById,
    handleAskTutorDeep,
    handleLaunchRemedialQuiz,
    handleStartFlashcardReview,
    handleOpenNotesForUnit,
    captureCurrentPageSnapshot,
  } = useWorkspace();

  // Keep visited tabs mounted (hidden when inactive) so switching tabs never destroys
  // unsaved NoteEditor drafts, active Chat streams, or graded Quiz answers.
  const [visitedTabs, setVisitedTabs] = useState<Set<StudioTab>>(
    () => new Set([activeTab])
  );

  useEffect(() => {
    setVisitedTabs((prev) => {
      if (prev.has(activeTab)) return prev;
      const next = new Set(prev);
      next.add(activeTab);
      return next;
    });
  }, [activeTab]);

  const [aiActionToast, setAiActionToast] = useState<{
    message: string;
    onUndo?: () => void;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showAiToast = useCallback((message: string, onUndo?: () => void) => {
    setAiActionToast({ message, onUndo });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      toastTimerRef.current = null;
      setAiActionToast(null);
    }, 6500);
  }, []);

  const handleAiNavigate = useCallback(
    (unitIndex: number, snippet?: string) => {
      const prevUnit = currentUnit;
      handleNavigate(unitIndex, snippet);
      if (prevUnit !== unitIndex) {
        showAiToast(
          locale === "vi"
            ? `AI đã chuyển tới Trang/Mục ${unitIndex}`
            : `AI jumped to Unit ${unitIndex}`,
          () => handleNavigate(prevUnit)
        );
      }
    },
    [currentUnit, handleNavigate, locale, showAiToast]
  );

  const handleAiUiAction = useCallback(
    (action: WorkspaceUiAction) => {
      const prevTab = activeTab;
      if (action.kind === "open_studio_tab") {
        setActiveTab(action.tab);
        showAiToast(
          locale === "vi"
            ? `AI đã mở tab Studio: ${action.tab}`
            : `AI opened Studio tab: ${action.tab}`,
          prevTab !== action.tab ? () => setActiveTab(prevTab) : undefined
        );
      } else if (action.kind === "open_note") {
        handleOpenNoteById(action.noteId);
        showAiToast(
          locale === "vi"
            ? `AI đã mở ghi chú${action.title ? `: ${action.title}` : ""}`
            : `AI opened note${action.title ? `: ${action.title}` : ""}`,
          prevTab !== "notes" ? () => setActiveTab(prevTab) : undefined
        );
      } else if (action.kind === "launch_quiz") {
        handleLaunchRemedialQuiz(action.unitIndex, action.remedial);
        showAiToast(
          locale === "vi" ? "AI đã mở bài kiểm tra Quiz" : "AI launched Quiz",
          prevTab !== "quiz" ? () => setActiveTab(prevTab) : undefined
        );
      } else if (action.kind === "start_flashcard_review") {
        handleStartFlashcardReview();
        showAiToast(
          locale === "vi"
            ? "AI đã mở phiên ôn tập Flashcards"
            : "AI started Flashcard review",
          prevTab !== "flashcards" ? () => setActiveTab(prevTab) : undefined
        );
      }
    },
    [
      activeTab,
      handleLaunchRemedialQuiz,
      handleOpenNoteById,
      handleStartFlashcardReview,
      locale,
      setActiveTab,
      showAiToast,
    ]
  );

  const studioContext = useMemo(
    () => ({
      activeTab,
      openNoteId,
      openNoteTitle: openNoteId
        ? notes.find((n) => n.id === openNoteId)?.title ?? null
        : null,
    }),
    [activeTab, notes, openNoteId]
  );

  const handleHighlightSaved = useCallback(() => {
    void loadHighlights();
  }, [loadHighlights]);

  const handleRefreshWeakSpots = useCallback(() => {
    void refreshWeakSpotCount();
  }, [refreshWeakSpotCount]);

  const getTabBadge = (key: string): number | undefined => {
    if (key === "notes") return notes.length + highlights.length || undefined;
    if (key === "coach") return weakSpotCount > 0 ? weakSpotCount : undefined;
    return undefined;
  };

  return (
    <div
      className="@container flex h-full flex-col overflow-hidden"
      style={{
        backgroundColor: "var(--bg-primary)",
      }}
    >
      {/* Studio Tab Bar */}
      <div
        className="grid grid-cols-3 @[520px]:grid-cols-6 gap-0.5 border-b px-1 py-1 shrink-0"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {STUDIO_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          const badge = getTabBadge(tab.key);
          return (
            <button
              key={tab.key}
              type="button"
              aria-label={t(tab.labelKey)}
              title={t(tab.labelKey)}
              aria-pressed={active}
              onPointerEnter={() => warmStudioTab(tab.key)}
              onFocus={() => warmStudioTab(tab.key)}
              onClick={() => setActiveTab(tab.key)}
              className="flex min-w-0 items-center justify-center gap-1 rounded-lg px-0.5 py-2 text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer"
              style={{
                backgroundColor: active ? "var(--accent-soft)" : "transparent",
                color: active ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="truncate">
                {t(tab.key === "mindmap" ? "shortMap" : tab.key === "coach" ? "shortCoach" :
                  tab.key === "chat" ? "shortChat" : tab.key === "flashcards" ? "navFlashcards" : tab.labelKey)}
              </span>
              {badge !== undefined && (
                <span
                  className="rounded-full px-1.5 text-[10px] font-bold"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    color: "var(--text-primary)",
                  }}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Studio Panels (lazy mount-once, CSS visibility toggle) */}
      <div className="flex-1 min-h-0 overflow-hidden relative">
        {aiActionToast && (
          <div
            className="absolute top-2.5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-medium shadow-lg max-w-[92%]"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--accent)",
              color: "var(--text-primary)",
            }}
          >
            <Sparkles
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <span className="truncate">{aiActionToast.message}</span>
            {aiActionToast.onUndo && (
              <button
                type="button"
                onClick={() => {
                  const undo = aiActionToast.onUndo;
                  setAiActionToast(null);
                  undo?.();
                }}
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer shrink-0"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                <RotateCcw className="h-3 w-3" />
                <span>{locale === "vi" ? "Hoàn tác" : "Undo"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setAiActionToast(null)}
              className="p-0.5 cursor-pointer opacity-60 hover:opacity-100 shrink-0"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}
        {(activeTab === "chat" || visitedTabs.has("chat")) && (
          <div className={activeTab === "chat" ? "h-full" : "hidden"}>
            <AIChatPanel
              videoStudy={!!studyVideoId(doc)}
              hasTranscript={!doc.tags.includes("youtube-chapters")}
              documentId={doc.id}
              currentUnit={currentUnit}
              currentUnitLabel={currentUnitLabel}
              units={units}
              toc={doc.toc}
              notes={notes}
              highlights={highlights}
              canCapturePage={doc.fileType === "pdf"}
              onCaptureCurrentPage={captureCurrentPageSnapshot}
              pendingTrigger={pendingChatTrigger}
              studioContext={studioContext}
              onConsumeTrigger={clearPendingChatTrigger}
              onNavigate={handleAiNavigate}
              onUiAction={handleAiUiAction}
              onOpenNote={handleOpenNoteById}
              onCreateFlashcardFromText={handleCreateFlashcardFromText}
              onSaveToNote={handleSaveToNote}
              onCreateBookmark={handleCreateBookmark}
              onFlashcardsSaved={bumpFlashcardsRefresh}
              onHighlightSaved={handleHighlightSaved}
            />
          </div>
        )}
        {(activeTab === "notes" || visitedTabs.has("notes")) && (
          <div data-quick-note-unit={quickCaptureUnit} className={activeTab === "notes" ? "h-full" : "hidden"}>
            <LazyNotesPanel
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
              isActiveTab={activeTab === "notes"}
              onClearOpenNote={clearOpenNote}
              onClearEditing={clearEditingHighlight}
              onRefreshHighlights={loadHighlights}
              onRefreshNotes={loadNotes}
              onLocalHighlightsChange={setHighlights}
              onLocalNotesChange={setNotes}
              onNavigate={handleNavigate}
              onCreateFlashcardFromHighlight={handleCreateFlashcardFromHighlight}
              onCreateFlashcardFromNote={handleCreateFlashcardFromNote}
              onCreateFlashcardFromText={handleCreateFlashcardFromText}
              onFlashcardsGenerated={bumpFlashcardsRefresh}
              onFeynmanCompleted={handleRefreshWeakSpots}
              onAskTutor={handleAskTutorDeep}
            />
          </div>
        )}
        {(activeTab === "flashcards" || visitedTabs.has("flashcards")) && (
          <div className={activeTab === "flashcards" ? "h-full" : "hidden"}>
            <LazyFlashcardsPanel
              documentId={doc.id}
              currentUnit={currentUnit}
              totalUnits={doc.totalUnits}
              isActiveTab={activeTab === "flashcards"}
              prefill={prefillFlashcard}
              onConsumePrefill={clearPrefillFlashcard}
              startReviewNonce={flashcardReviewNonce}
              refreshKey={flashcardsRefreshKey}
              onNavigate={handleNavigate}
              onAskTutor={handleAskTutorDeep}
              onReviewCompleted={handleRefreshWeakSpots}
            />
          </div>
        )}
        {(activeTab === "quiz" || visitedTabs.has("quiz")) && (
          <div className={activeTab === "quiz" ? "h-full" : "hidden"}>
            <LazyQuizPanel
              documentId={doc.id}
              currentUnit={currentUnit}
              currentUnitLabel={currentUnitLabel}
              totalUnits={doc.totalUnits}
              externalTrigger={quizExternalTrigger}
              onConsumeExternalTrigger={clearQuizExternalTrigger}
              onNavigate={handleNavigate}
              onAskTutor={handleAskTutorDeep}
              onFlashcardCreated={bumpFlashcardsRefresh}
              onQuizGraded={handleRefreshWeakSpots}
            />
          </div>
        )}
        {(activeTab === "mindmap" || visitedTabs.has("mindmap")) && (
          <div className={activeTab === "mindmap" ? "h-full" : "hidden"}>
            <LazyMindmapPanel
              documentId={doc.id}
              currentUnit={currentUnit}
              currentUnitLabel={currentUnitLabel}
              documentNotes={notes}
              onNavigate={handleNavigate}
              onAskTutor={handleAskTutorDeep}
              onCreateFlashcardFromText={handleCreateFlashcardFromText}
              onSaveToNote={handleSaveToNote}
              onAppendToNote={handleAppendToNote}
              onOpenNote={handleOpenNoteById}
            />
          </div>
        )}
        {(activeTab === "coach" || visitedTabs.has("coach")) && (
          <div className={activeTab === "coach" ? "h-full" : "hidden"}>
            <LazyStudyCoachPanel
              documentId={doc.id}
              onNavigate={handleNavigate}
              onLaunchRemedialQuiz={handleLaunchRemedialQuiz}
              onStartFlashcardReview={handleStartFlashcardReview}
              onAskTutor={handleAskTutorDeep}
              onOpenNotesForUnit={handleOpenNotesForUnit}
              onWeakSpotCountChange={setWeakSpotCount}
            />
          </div>
        )}
      </div>
    </div>
  );
}
