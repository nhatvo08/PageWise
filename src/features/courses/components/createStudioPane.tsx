"use client";

import React from "react";
import { X } from "lucide-react";
import type { CourseDetail, CourseStudioItem, CrossDocCitation, StudioGeneratableKind } from "../schemas";
import { AudioOverviewPlayer } from "./AudioOverviewPlayer";
import { CourseStudioPane, type StudioViewMode } from "./CourseStudioPane";
import { StudioArtifactViewer } from "./StudioArtifactViewer";

interface CreateStudioPaneArgs {
  course: CourseDetail;
  setFocusView: React.Dispatch<React.SetStateAction<StudioViewMode | null>>;
  setStudioView: React.Dispatch<React.SetStateAction<StudioViewMode>>;
  handleDeleteStudioItem: (itemId: string) => Promise<void>;
  handleConvertStudioToSource: (itemId: string) => Promise<void>;
  handleExportStudioToNotes: (itemId: string) => Promise<void>;
  handleInspectCitation: (citation: CrossDocCitation) => void;
  triggerChatPrompt: (text: string) => void;
  handleUpdateStudioItem: (itemId: string, updates: { title?: string; contentMarkdown?: string; isPinned?: boolean; }) => Promise<void>;
  studioError: string | null;
  setStudioError: React.Dispatch<React.SetStateAction<string | null>>;
  studioItems: CourseStudioItem[];
  loadingStudio: boolean;
  generatingKind: string | null;
  studioView: StudioViewMode;
  focusView: StudioViewMode | null;
  handleCreateBlankNote: () => Promise<void>;
  handleGenerateStudioArtifact: (kind: StudioGeneratableKind) => Promise<void>;
  setShowFlashcardsModal: React.Dispatch<React.SetStateAction<boolean>>;
  setShowAudioModal: React.Dispatch<React.SetStateAction<boolean>>;
  renderExamPanel: () => React.JSX.Element;
  renderMasteryPanel: () => React.JSX.Element;
}

export function createStudioPane({
  course, setFocusView, setStudioView, handleDeleteStudioItem, handleConvertStudioToSource,
  handleExportStudioToNotes, handleInspectCitation, triggerChatPrompt, handleUpdateStudioItem,
  studioError, setStudioError, studioItems, loadingStudio, generatingKind, studioView,
  focusView, handleCreateBlankNote, handleGenerateStudioArtifact, setShowFlashcardsModal,
  setShowAudioModal, renderExamPanel, renderMasteryPanel,
}: CreateStudioPaneArgs) {
  const renderStudioItemViewer = (
    item: CourseStudioItem,
    inFocus = false
  ) => {
    if (item.kind === "audio") {
      return (
        <AudioOverviewPlayer
          courseId={course.id}
          item={item}
          onBack={() =>
            inFocus ? setFocusView(null) : setStudioView({ type: "home" })
          }
          onExpandFocus={
            inFocus
              ? undefined
              : () => setFocusView({ type: "item", itemId: item.id })
          }
          onDelete={async (id) => {
            await handleDeleteStudioItem(id);
            setStudioView({ type: "home" });
          }}
          onConvertToSource={handleConvertStudioToSource}
          onExportToNotes={handleExportStudioToNotes}
          onInspectCitation={(c) => {
            if (inFocus) setFocusView(null);
            handleInspectCitation(c);
          }}
          onAskChat={triggerChatPrompt}
        />
      );
    }

    return (
      <StudioArtifactViewer
        item={item}
        onBack={() =>
          inFocus ? setFocusView(null) : setStudioView({ type: "home" })
        }
        onExpandFocus={
          inFocus
            ? undefined
            : () => setFocusView({ type: "item", itemId: item.id })
        }
        onSave={handleUpdateStudioItem}
        onDelete={async (id) => {
          await handleDeleteStudioItem(id);
          setStudioView({ type: "home" });
        }}
        onConvertToSource={handleConvertStudioToSource}
        onExportToNotes={handleExportStudioToNotes}
        onInspectCitation={(c) => {
          if (inFocus) setFocusView(null);
          handleInspectCitation(c);
        }}
        onAskChat={triggerChatPrompt}
      />
    );
  };

  const studioNode = (
    <div className="flex h-full flex-col overflow-hidden">
      {studioError && (
        <div
          className="mx-3 mt-2 rounded-xl px-3 py-2 text-xs flex items-center justify-between gap-2"
          style={{
            backgroundColor: "var(--danger-soft)",
            color: "var(--danger)",
          }}
        >
          <span className="truncate">{studioError}</span>
          <button
            type="button"
            onClick={() => setStudioError(null)}
            className="cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      <div className="flex-1 min-h-0">
        <CourseStudioPane
          course={course}
          items={studioItems}
          loadingItems={loadingStudio}
          generatingKind={generatingKind}
          viewMode={studioView}
          focusedItemId={focusView?.type === "item" ? focusView.itemId : null}
          onCloseFocus={() => setFocusView(null)}
          onChangeView={setStudioView}
          onOpenFocus={(mode) => setFocusView(mode)}
          onCreateBlankNote={handleCreateBlankNote}
          onUpdateItem={handleUpdateStudioItem}
          onDeleteItem={handleDeleteStudioItem}
          onInspectCitation={handleInspectCitation}
          onGenerateStudioKind={(kind) =>
            void handleGenerateStudioArtifact(kind)
          }
          onOpenFlashcardsModal={() => setShowFlashcardsModal(true)}
          onOpenAudioModal={() => setShowAudioModal(true)}
          renderCustomItemViewer={(item) => renderStudioItemViewer(item, false)}
          renderExamPanel={renderExamPanel}
          renderMasteryPanel={renderMasteryPanel}
        />
      </div>
    </div>
  );

  return { studioNode, renderStudioItemViewer };
}
