"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { AIChatPanel } from "@/features/chat";
import type { StudioTab } from "@/contracts";
import {
  STUDIO_TABS,
  LazyNotesPanel,
  LazyFlashcardsPanel,
  LazyQuizPanel,
  LazyMindmapPanel,
  LazyStudyCoachPanel,
} from "./tab-registry";
import { useWorkspace } from "./workspace-store";

export function StudioPane() {
  const { t } = useApp();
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
        {visitedTabs.has("chat") && (
          <div className={activeTab === "chat" ? "h-full" : "hidden"}>
            <AIChatPanel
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
              onConsumeTrigger={clearPendingChatTrigger}
              onNavigate={handleNavigate}
              onCreateFlashcardFromText={handleCreateFlashcardFromText}
              onSaveToNote={handleSaveToNote}
              onCreateBookmark={handleCreateBookmark}
              onFlashcardsSaved={bumpFlashcardsRefresh}
              onHighlightSaved={() => void loadHighlights()}
            />
          </div>
        )}
        {visitedTabs.has("notes") && (
          <div className={activeTab === "notes" ? "h-full" : "hidden"}>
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
              onFeynmanCompleted={() => void refreshWeakSpotCount()}
              onAskTutor={handleAskTutorDeep}
            />
          </div>
        )}
        {visitedTabs.has("flashcards") && (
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
              onReviewCompleted={() => void refreshWeakSpotCount()}
            />
          </div>
        )}
        {visitedTabs.has("quiz") && (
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
              onQuizGraded={() => void refreshWeakSpotCount()}
            />
          </div>
        )}
        {visitedTabs.has("mindmap") && (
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
        {activeTab === "coach" && (
          <div className="h-full">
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
