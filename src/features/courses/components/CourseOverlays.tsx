"use client";

import React from "react";
import { X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CourseDetail, CourseStudioItem } from "../schemas";
import { AddSourceModal } from "./AddSourceModal";
import { AudioOverviewModal } from "./AudioOverviewModal";
import { type StudioViewMode } from "./CourseStudioPane";
import { StudioFlashcardModal } from "./StudioFlashcardModal";

interface CourseOverlaysProps {
  focusView: StudioViewMode | null;
  setFocusView: React.Dispatch<React.SetStateAction<StudioViewMode | null>>;
  t: ReturnType<typeof useApp>["t"];
  renderExamPanel: () => React.JSX.Element;
  renderMasteryPanel: () => React.JSX.Element;
  studioItems: CourseStudioItem[];
  renderStudioItemViewer: (item: CourseStudioItem, inFocus?: boolean) => React.JSX.Element;
  showAddSource: boolean;
  course: CourseDetail;
  setShowAddSource: React.Dispatch<React.SetStateAction<boolean>>;
  setCourse: React.Dispatch<React.SetStateAction<CourseDetail>>;
  setSelectedDocIds: React.Dispatch<React.SetStateAction<string[]>>;
  showFlashcardsModal: boolean;
  selectedDocIds: string[];
  setShowFlashcardsModal: React.Dispatch<React.SetStateAction<boolean>>;
  refreshCourse: () => Promise<void>;
  showAudioModal: boolean;
  setShowAudioModal: React.Dispatch<React.SetStateAction<boolean>>;
  setStudioItems: React.Dispatch<React.SetStateAction<CourseStudioItem[]>>;
  setStudioView: React.Dispatch<React.SetStateAction<StudioViewMode>>;
  setShowRight: React.Dispatch<React.SetStateAction<boolean>>;
}

export function CourseOverlays({
  focusView, setFocusView, t, renderExamPanel, renderMasteryPanel, studioItems,
  renderStudioItemViewer, showAddSource, course, setShowAddSource, setCourse,
  setSelectedDocIds, showFlashcardsModal, selectedDocIds, setShowFlashcardsModal,
  refreshCourse, showAudioModal, setShowAudioModal, setStudioItems, setStudioView,
  setShowRight,
}: CourseOverlaysProps) {
  return (
    <>
      {focusView && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.55)" }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setFocusView(null);
          }}
        >
          <div
            className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
            }}
          >
            <div
              className="flex items-center justify-between border-b px-4 py-3"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <span className="text-sm font-bold">
                {focusView.type === "exam"
                  ? t("nbToolExam")
                  : focusView.type === "mastery"
                    ? t("nbToolMastery")
                    : t("nbStudio")}
              </span>
              <button
                type="button"
                onClick={() => setFocusView(null)}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <X className="h-3.5 w-3.5" />
                <span>{t("nbExitFocus")}</span>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {focusView.type === "exam" && renderExamPanel()}
              {focusView.type === "mastery" && renderMasteryPanel()}
              {focusView.type === "item" &&
                (() => {
                  const found = studioItems.find(
                    (i) => i.id === focusView.itemId
                  );
                  if (!found) return null;
                  return renderStudioItemViewer(found, true);
                })()}
            </div>
          </div>
        </div>
      )}

      <AddSourceModal
        open={showAddSource}
        course={course}
        onClose={() => setShowAddSource(false)}
        onUpdated={(next, newlyAddedDocIds) => {
          setCourse(next);
          if (newlyAddedDocIds && newlyAddedDocIds.length > 0) {
            setSelectedDocIds((prev) => {
              const nextSet = new Set(prev);
              for (const id of newlyAddedDocIds) nextSet.add(id);
              return Array.from(nextSet);
            });
          } else {
            setSelectedDocIds(next.documents.map((d) => d.id));
          }
        }}
      />

      <StudioFlashcardModal
        open={showFlashcardsModal}
        courseId={course.id}
        selectedDocIds={selectedDocIds}
        onClose={() => setShowFlashcardsModal(false)}
        onCommitted={() => {
          void refreshCourse();
        }}
      />

      <AudioOverviewModal
        open={showAudioModal}
        courseId={course.id}
        selectedDocIds={selectedDocIds}
        onClose={() => setShowAudioModal(false)}
        onGenerated={(item) => {
          setStudioItems((prev) => [item, ...prev]);
          setStudioView({ type: "item", itemId: item.id });
          setShowRight(true);
        }}
      />
    </>
  );
}
