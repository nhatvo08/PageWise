"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { WorkspaceUiAction } from "@/features/chat";
import type { StudioTab } from "@/contracts";
import { StudioTabBar } from "./components/StudioTabBar";
import { UnitEndMicroCheck } from "./components/UnitEndMicroCheck";
import { useWorkspace } from "./workspace-store";
import { StudioAiActionToast, StudioTabPanels } from "./StudioPaneParts";

export function StudioPane() {
  const { locale } = useApp();
  const [showExtraStudyTabs, setShowExtraStudyTabs] = useState(false);
  const workspace = useWorkspace();
  const {
    doc,
    currentUnit,
    currentUnitLabel,
    notes,
    highlights,
    activeTab,
    setActiveTab,
    openNoteId,
    weakSpotCount,
    refreshWeakSpotCount,
    loadHighlights,
    handleNavigate,
    handleOpenNoteById,
    handleAskTutorDeep,
    handleLaunchRemedialQuiz,
    handleStartFlashcardReview,
  } = workspace;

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

  return (
    <div
      className="@container flex h-full flex-col overflow-hidden"
      style={{ backgroundColor: "var(--bg-primary)" }}
    >
      <StudioTabBar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        showExtraStudyTabs={showExtraStudyTabs}
        onToggleExtraStudyTabs={() => setShowExtraStudyTabs((v) => !v)}
        notesCount={notes.length + highlights.length}
        weakSpotCount={weakSpotCount}
      />

      {/* Studio Panels (lazy mount-once, CSS visibility toggle) */}
      <div className="flex-1 min-h-0 overflow-hidden relative">
        {aiActionToast && (
          <StudioAiActionToast
            toast={aiActionToast}
            locale={locale}
            onDismiss={() => setAiActionToast(null)}
          />
        )}
        <StudioTabPanels
          workspace={workspace}
          visitedTabs={visitedTabs}
          studioContext={studioContext}
          onAiNavigate={handleAiNavigate}
          onAiUiAction={handleAiUiAction}
          onHighlightSaved={handleHighlightSaved}
          onRefreshWeakSpots={handleRefreshWeakSpots}
        />
      </div>

      <UnitEndMicroCheck
        documentId={doc.id}
        currentUnit={currentUnit}
        currentUnitLabel={currentUnitLabel}
        onAskTutorDirect={(prompt, unitIdx) =>
          handleAskTutorDeep(prompt, unitIdx, "unit")
        }
      />
    </div>
  );
}
