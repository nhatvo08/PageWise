"use client";

import { useApp } from "@/components/providers/AppProvider";
import { AIChatPanel } from "@/components/studio/AIChatPanel";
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
    handleNavigate,
    handleCreateFlashcardFromText,
    handleCreateFlashcardFromHighlight,
    handleCreateFlashcardFromNote,
    handleSaveToNote,
    handleAskTutorDeep,
    handleLaunchRemedialQuiz,
    handleStartFlashcardReview,
  } = useWorkspace();

  const getTabBadge = (key: string): number | undefined => {
    if (key === "notes") return notes.length + highlights.length || undefined;
    if (key === "coach") return weakSpotCount > 0 ? weakSpotCount : undefined;
    return undefined;
  };

  return (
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
        {STUDIO_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          const badge = getTabBadge(tab.key);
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
              <span>{t(tab.labelKey)}</span>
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
            onClearOpenNote={clearOpenNote}
            onClearEditing={clearEditingHighlight}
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
          <LazyFlashcardsPanel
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
          <LazyQuizPanel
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
          <LazyMindmapPanel
            documentId={doc.id}
            currentUnit={currentUnit}
            currentUnitLabel={currentUnitLabel}
            onNavigate={handleNavigate}
            onAskTutor={handleAskTutorDeep}
            onSaveToNote={handleSaveToNote}
          />
        )}
        {activeTab === "coach" && (
          <LazyStudyCoachPanel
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
}
