"use client";

import dynamic from "next/dynamic";
import { RotateCcw, Sparkles, X } from "lucide-react";
import type { WorkspaceUiAction } from "@/features/chat";
import type { StudioTab } from "@/contracts";
import { studyVideoId } from "@/lib/adapters/youtube-url";
import {
  LazyNotesPanel,
  LazyFlashcardsPanel,
  LazyQuizPanel,
  LazyMindmapPanel,
  LazyStudyCoachPanel,
} from "./tab-registry";
import type { useWorkspace } from "./workspace-store";

const AIChatPanel = dynamic(() => import("@/features/chat").then((m) => m.AIChatPanel));

export function StudioAiActionToast({
  toast,
  locale,
  onDismiss,
}: {
  toast: { message: string; onUndo?: () => void };
  locale: "vi" | "en";
  onDismiss: () => void;
}) {
  return (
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
      <span className="truncate">{toast.message}</span>
      {toast.onUndo && (
        <button
          type="button"
          onClick={() => {
            const undo = toast.onUndo;
            onDismiss();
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
        onClick={onDismiss}
        className="p-0.5 cursor-pointer opacity-60 hover:opacity-100 shrink-0"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}

type WorkspaceContextValue = ReturnType<typeof useWorkspace>;

interface StudioTabPanelsProps {
  workspace: WorkspaceContextValue;
  visitedTabs: Set<StudioTab>;
  studioContext: {
    activeTab: StudioTab;
    openNoteId: string | null;
    openNoteTitle: string | null;
  };
  onAiNavigate: (unitIndex: number, snippet?: string) => void;
  onAiUiAction: (action: WorkspaceUiAction) => void;
  onHighlightSaved: () => void;
  onRefreshWeakSpots: () => void;
}

export function StudioTabPanels({
  workspace: ws,
  visitedTabs,
  studioContext,
  onAiNavigate,
  onAiUiAction,
  onHighlightSaved,
  onRefreshWeakSpots,
}: StudioTabPanelsProps) {
  const { activeTab, doc, currentUnit, currentUnitLabel, units, notes, highlights } = ws;

  return (
    <>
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
            onCaptureCurrentPage={ws.captureCurrentPageSnapshot}
            pendingTrigger={ws.pendingChatTrigger}
            studioContext={studioContext}
            onConsumeTrigger={ws.clearPendingChatTrigger}
            onNavigate={onAiNavigate}
            onUiAction={onAiUiAction}
            onOpenNote={ws.handleOpenNoteById}
            onCreateFlashcardFromText={ws.handleCreateFlashcardFromText}
            onSaveToNote={ws.handleSaveToNote}
            onCreateBookmark={ws.handleCreateBookmark}
            onFlashcardsSaved={ws.bumpFlashcardsRefresh}
            onHighlightSaved={onHighlightSaved}
          />
        </div>
      )}
      {(activeTab === "notes" || visitedTabs.has("notes")) && (
        <div
          data-quick-note-unit={ws.quickCaptureUnit}
          className={activeTab === "notes" ? "h-full" : "hidden"}
        >
          <LazyNotesPanel
            documentId={doc.id}
            documentTitle={doc.title}
            units={units}
            currentUnit={currentUnit}
            currentUnitLabel={currentUnitLabel}
            notes={notes}
            highlights={highlights}
            editingHighlightId={ws.editingHighlightId}
            quickCaptureNonce={ws.quickCaptureNonce}
            quickCaptureUnit={ws.quickCaptureUnit}
            openNoteId={ws.openNoteId}
            isActiveTab={activeTab === "notes"}
            onClearOpenNote={ws.clearOpenNote}
            onClearEditing={ws.clearEditingHighlight}
            onRefreshHighlights={ws.loadHighlights}
            onRefreshNotes={ws.loadNotes}
            onLocalHighlightsChange={ws.setHighlights}
            onLocalNotesChange={ws.setNotes}
            onNavigate={ws.handleNavigate}
            onCreateFlashcardFromHighlight={ws.handleCreateFlashcardFromHighlight}
            onCreateFlashcardFromNote={ws.handleCreateFlashcardFromNote}
            onCreateFlashcardFromText={ws.handleCreateFlashcardFromText}
            onFlashcardsGenerated={ws.bumpFlashcardsRefresh}
            onFeynmanCompleted={onRefreshWeakSpots}
            onAskTutor={ws.handleAskTutorDeep}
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
            prefill={ws.prefillFlashcard}
            onConsumePrefill={ws.clearPrefillFlashcard}
            startReviewNonce={ws.flashcardReviewNonce}
            refreshKey={ws.flashcardsRefreshKey}
            onNavigate={ws.handleNavigate}
            onAskTutor={ws.handleAskTutorDeep}
            onReviewCompleted={onRefreshWeakSpots}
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
            externalTrigger={ws.quizExternalTrigger}
            onConsumeExternalTrigger={ws.clearQuizExternalTrigger}
            onNavigate={ws.handleNavigate}
            onAskTutor={ws.handleAskTutorDeep}
            onFlashcardCreated={ws.bumpFlashcardsRefresh}
            onQuizGraded={onRefreshWeakSpots}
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
            onNavigate={ws.handleNavigate}
            onAskTutor={ws.handleAskTutorDeep}
            onCreateFlashcardFromText={ws.handleCreateFlashcardFromText}
            onSaveToNote={ws.handleSaveToNote}
            onAppendToNote={ws.handleAppendToNote}
            onOpenNote={ws.handleOpenNoteById}
          />
        </div>
      )}
      {(activeTab === "coach" || visitedTabs.has("coach")) && (
        <div className={activeTab === "coach" ? "h-full" : "hidden"}>
          <LazyStudyCoachPanel
            documentId={doc.id}
            onNavigate={ws.handleNavigate}
            onLaunchRemedialQuiz={ws.handleLaunchRemedialQuiz}
            onStartFlashcardReview={ws.handleStartFlashcardReview}
            onAskTutor={ws.handleAskTutorDeep}
            onOpenNotesForUnit={ws.handleOpenNotesForUnit}
            onWeakSpotCountChange={ws.setWeakSpotCount}
          />
        </div>
      )}
    </>
  );
}
