"use client";

import type React from "react";
import { NotebookMobileTabs } from "./NotebookMobileTabs";
import { CourseDocumentStage } from "./CourseDocumentStage";
import { CourseChatPanel } from "./CourseChatPanel";
import { CourseExamPanel } from "./CourseExamPanel";
import { CourseMasteryPanel } from "./CourseMasteryPanel";
import { CourseSourcesPane } from "./CourseSourcesPane";
import { createStudioPane } from "./createStudioPane";
import type { StudioViewMode } from "./CourseStudioPane";
import type { useApp } from "@/components/providers/AppProvider";
import { StudioGenerateModal } from "./StudioGenerateModal";
import { CourseHeader } from "./CourseHeader";
import { CoursePanes } from "./CoursePanes";
import { CourseOverlays } from "./CourseOverlays";
import type { LearningMode } from "@/contracts";
import type { WorkspaceUiAction } from "@/features/chat";
import type {
  CourseDetail,
  CourseOverview,
  CourseStudioItem,
  CourseWeakSpotItem,
  CrossDocCitation,
  GenerateStudioArtifactInput,
  StudioGeneratableKind,
} from "../schemas";
import type { MobilePane } from "./CourseNotebookWorkspaceHelpers";
import type { SourceInspectionTarget } from "./SourceGuideViewer";

function computeDaysLeft(date: string | null) {
  return date
    ? Math.ceil((Date.parse(date + "T00:00:00") - new Date().setHours(0, 0, 0, 0)) / 86400000)
    : null;
}

export interface CourseNotebookWorkspaceViewProps {
  course: CourseDetail;
  setCourse: React.Dispatch<React.SetStateAction<CourseDetail>>;
  selectedDocIds: string[];
  setSelectedDocIds: React.Dispatch<React.SetStateAction<string[]>>;
  locale: "vi" | "en";
  t: ReturnType<typeof useApp>["t"];
  isDesktop: boolean;
  showLeft: boolean;
  setShowLeft: React.Dispatch<React.SetStateAction<boolean>>;
  showRight: boolean;
  setShowRight: React.Dispatch<React.SetStateAction<boolean>>;
  mobilePane: MobilePane;
  setMobilePane: React.Dispatch<React.SetStateAction<MobilePane>>;
  showAddSource: boolean;
  setShowAddSource: React.Dispatch<React.SetStateAction<boolean>>;
  showFlashcardsModal: boolean;
  setShowFlashcardsModal: React.Dispatch<React.SetStateAction<boolean>>;
  showAudioModal: boolean;
  setShowAudioModal: React.Dispatch<React.SetStateAction<boolean>>;
  pendingPrompt: { id: number; text: string } | null;
  setPendingPrompt: React.Dispatch<React.SetStateAction<{ id: number; text: string } | null>>;
  range: [number, number] | undefined;
  setRange: React.Dispatch<React.SetStateAction<[number, number] | undefined>>;
  stage: ReturnType<typeof import("./useNotebookStage").useNotebookStage>;
  studio: {
    studioItems: CourseStudioItem[];
    setStudioItems: React.Dispatch<React.SetStateAction<CourseStudioItem[]>>;
    loadingStudio: boolean;
    generatingKind: string | null;
    studioError: string | null;
    setStudioError: React.Dispatch<React.SetStateAction<string | null>>;
    studioView: StudioViewMode;
    setStudioView: React.Dispatch<React.SetStateAction<StudioViewMode>>;
    focusView: StudioViewMode | null;
    setFocusView: React.Dispatch<React.SetStateAction<StudioViewMode | null>>;
    generate: StudioGeneratableKind | null;
    configure: React.Dispatch<React.SetStateAction<StudioGeneratableKind | null>>;
    handlePinToStudio: (payload: {
      title: string;
      contentMarkdown: string;
      citations: CrossDocCitation[];
    }) => Promise<void>;
    handleCreateBlankNote: () => Promise<void>;
    handleUpdateStudioItem: (
      itemId: string,
      updates: { title?: string; contentMarkdown?: string; isPinned?: boolean }
    ) => Promise<void>;
    handleDeleteStudioItem: (itemId: string) => Promise<void>;
    handleGenerateStudioArtifact: (kind: StudioGeneratableKind) => Promise<void>;
    runStudio: (input: GenerateStudioArtifactInput) => Promise<void>;
    handleConvertStudioToSource: (itemId: string) => Promise<void>;
    handleExportStudioToNotes: (itemId: string) => Promise<void>;
  };
  refreshCourse: () => Promise<void>;
  handlers: {
    handleToggleLearningMode: (nextMode: LearningMode) => Promise<void>;
    triggerChatPrompt: (text: string) => void;
    handleInspectCitation: (citation: CrossDocCitation) => void;
    handleToggleDoc: (docId: string) => void;
    handleToggleAllDocs: () => void;
    handleOverviewUpdated: (overview: CourseOverview) => void;
    handleAskWeakSpot: (ws: CourseWeakSpotItem) => void;
    handleDrillWeakSpotExam: (ws: CourseWeakSpotItem) => void;
    handleCourseUiAction: (action: WorkspaceUiAction) => void;
    handleCourseStudioSaved: (itemId?: string) => void;
  };
  open: (target: SourceInspectionTarget, compare?: SourceInspectionTarget) => void;
  switchTo: (side: "chat" | "studio") => void;
}

export function CourseNotebookWorkspaceView(p: CourseNotebookWorkspaceViewProps) {
  const { course, selectedDocIds, locale, t, stage, studio, handlers } = p;

  const renderExamPanel = () => (
    <CourseExamPanel
      unitRange={p.range}
      courseId={course.id}
      selectedDocIds={selectedDocIds}
      hasDocuments={course.documents.length > 0}
      active={studio.studioView.type === "exam" || studio.focusView?.type === "exam"}
      onSubmitted={() => void p.refreshCourse()}
      onInspectCitation={(c) => {
        studio.setFocusView(null);
        handlers.handleInspectCitation(c);
      }}
    />
  );

  const renderMasteryPanel = () => (
    <CourseMasteryPanel
      inspect={(a, b) => {
        studio.setFocusView(null);
        p.open(
          { documentId: a.documentId, unitIndex: a.unitIndex, query: a.snippet },
          b ? { documentId: b.documentId, unitIndex: b.unitIndex, query: b.snippet } : undefined
        );
      }}
      ask={(q, ids) => {
        p.setSelectedDocIds([...new Set(ids)]);
        handlers.triggerChatPrompt(q);
      }}
      exam={(id, start, end) => {
        p.setRange([start, end]);
        p.setSelectedDocIds([id]);
        studio.setFocusView({ type: "exam" });
      }}
      course={course}
      onAskWeakSpot={handlers.handleAskWeakSpot}
      onDrillWeakSpotExam={handlers.handleDrillWeakSpotExam}
    />
  );

  const { studioNode, renderStudioItemViewer } = createStudioPane({
    course,
    setFocusView: studio.setFocusView,
    setStudioView: studio.setStudioView,
    handleDeleteStudioItem: studio.handleDeleteStudioItem,
    handleConvertStudioToSource: studio.handleConvertStudioToSource,
    handleExportStudioToNotes: studio.handleExportStudioToNotes,
    handleInspectCitation: handlers.handleInspectCitation,
    triggerChatPrompt: handlers.triggerChatPrompt,
    handleUpdateStudioItem: studio.handleUpdateStudioItem,
    studioError: studio.studioError,
    setStudioError: studio.setStudioError,
    studioItems: studio.studioItems,
    loadingStudio: studio.loadingStudio,
    generatingKind: studio.generatingKind,
    studioView: studio.studioView,
    focusView: studio.focusView,
    handleCreateBlankNote: studio.handleCreateBlankNote,
    handleGenerateStudioArtifact: studio.handleGenerateStudioArtifact,
    setShowFlashcardsModal: p.setShowFlashcardsModal,
    setShowAudioModal: p.setShowAudioModal,
    renderExamPanel,
    renderMasteryPanel,
  });

  const sourcesNode = (
    <CourseSourcesPane
      course={course}
      selectedDocIds={selectedDocIds}
      onToggleDoc={handlers.handleToggleDoc}
      onToggleAll={handlers.handleToggleAllDocs}
      onOpenAddModal={() => p.setShowAddSource(true)}
      inspectTarget={null}
      updated={stage.updated}
      onInspectSource={(target) => {
        if (target) p.open(target);
      }}
      onAskQuestion={handlers.triggerChatPrompt}
    />
  );

  const chatNode = (
    <CourseChatPanel
      course={course}
      selectedDocIds={selectedDocIds}
      pendingPrompt={p.pendingPrompt}
      onPendingPromptConsumed={() => p.setPendingPrompt(null)}
      onOverviewUpdated={handlers.handleOverviewUpdated}
      onInspectCitation={handlers.handleInspectCitation}
      onPinToStudio={studio.handlePinToStudio}
      onCourseUiAction={handlers.handleCourseUiAction}
      onCourseStudioSaved={handlers.handleCourseStudioSaved}
    />
  );

  return (
    <div {...stage.dragProps} className="relative flex flex-1 flex-col overflow-hidden">
      {stage.dragging && (
        <div className="pointer-events-none absolute inset-2 z-50 grid place-items-center rounded-xl border-2 border-dashed bg-[var(--bg-elevated)] opacity-90">
          {t("nbDrop")}
        </div>
      )}
      {stage.status && (
        <button className="text-xs" onClick={() => stage.report("")}>
          {stage.status}
        </button>
      )}
      {studio.generate && (
        <StudioGenerateModal
          kind={studio.generate}
          course={course}
          selected={selectedDocIds}
          close={() => studio.configure(null)}
          run={studio.runStudio}
        />
      )}
      <CourseHeader
        course={course}
        daysLeft={computeDaysLeft(course.examDate)}
        locale={locale}
        setShowLeft={p.setShowLeft}
        showLeft={p.showLeft}
        t={t}
        setShowRight={
          stage.active && !stage.hidden
            ? () => p.switchTo(stage.side === "chat" ? "studio" : "chat")
            : p.setShowRight
        }
        showRight={stage.active && !stage.hidden ? stage.side === "studio" : p.showRight}
        onToggleLearningMode={(m) => void handlers.handleToggleLearningMode(m)}
      />
      {!p.isDesktop && (
        <NotebookMobileTabs
          mobilePane={p.mobilePane}
          setMobilePane={p.setMobilePane}
          count={studio.studioItems.length}
          sources={course.documents.length}
          stage={!!stage.active && !stage.hidden}
        />
      )}
      <CoursePanes
        stage={stage}
        stageNode={
          <CourseDocumentStage
            stage={stage}
            course={course}
            pin={studio.handlePinToStudio}
            ask={(s, id) => {
              p.setSelectedDocIds([id]);
              handlers.triggerChatPrompt(s);
            }}
          />
        }
        isDesktop={p.isDesktop}
        showLeft={p.showLeft}
        sourcesNode={sourcesNode}
        chatNode={chatNode}
        showRight={p.showRight}
        studioNode={studioNode}
        mobilePane={p.mobilePane}
      />
      <CourseOverlays
        focusView={studio.focusView}
        setFocusView={studio.setFocusView}
        t={t}
        renderExamPanel={renderExamPanel}
        renderMasteryPanel={renderMasteryPanel}
        studioItems={studio.studioItems}
        renderStudioItemViewer={renderStudioItemViewer}
        showAddSource={p.showAddSource}
        course={course}
        setShowAddSource={p.setShowAddSource}
        setCourse={p.setCourse}
        setSelectedDocIds={p.setSelectedDocIds}
        showFlashcardsModal={p.showFlashcardsModal}
        selectedDocIds={selectedDocIds}
        setShowFlashcardsModal={p.setShowFlashcardsModal}
        refreshCourse={p.refreshCourse}
        showAudioModal={p.showAudioModal}
        setShowAudioModal={p.setShowAudioModal}
        setStudioItems={studio.setStudioItems}
        setStudioView={studio.setStudioView}
        setShowRight={p.setShowRight}
      />
    </div>
  );
}
