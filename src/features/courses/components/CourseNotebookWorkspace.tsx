"use client";
import { useCallback, useEffect, useState } from "react";
import {NotebookMobileTabs} from "./NotebookMobileTabs";
import {useNotebookStage} from "./useNotebookStage";
import {CourseDocumentStage} from "./CourseDocumentStage";
import { useApp } from "@/components/providers/AppProvider";
import type { WorkspaceUiAction } from "@/features/chat";
import {
  convertStudioItemToSourceApi, createCourseStudioNoteApi, deleteCourseStudioItemApi,
  exportStudioItemToVaultNotesApi, generateStudioArtifactApi, getCourseDetailApi,
  listCourseStudioItemsApi, updateCourseApi, updateCourseStudioItemApi,
} from "../api";
import type { LearningMode } from "@/contracts";
import type {
  CourseDetail, CourseOverview, CourseStudioItem, CourseWeakSpotItem, CrossDocCitation,
  StudioGeneratableKind,
} from "../schemas";
import { CourseChatPanel } from "./CourseChatPanel";
import { CourseExamPanel } from "./CourseExamPanel";
import { CourseMasteryPanel } from "./CourseMasteryPanel";
import { CourseSourcesPane } from "./CourseSourcesPane";
import { type StudioViewMode } from "./CourseStudioPane";
import { createStudioPane } from "./createStudioPane";
import {StudioGenerateModal} from "./StudioGenerateModal";
import {CourseHeader} from "./CourseHeader";
import { CoursePanes } from "./CoursePanes";
import { CourseOverlays } from "./CourseOverlays";
export type MobilePane = "stage" | "sources" | "chat" | "studio";
function computeDaysLeft(date:string|null){return date?Math.ceil((Date.parse(date+"T00:00:00")-new Date().setHours(0,0,0,0))/86400000):null}
interface CourseNotebookWorkspaceProps {
  initialCourse: CourseDetail;
}
export function CourseNotebookWorkspace({
  initialCourse,
}: CourseNotebookWorkspaceProps) {
  const { locale, t } = useApp();
  const [course, setCourse] = useState<CourseDetail>(initialCourse);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>(() =>
    initialCourse.documents.map((d) => d.id)
  );
  const [showAddSource, setShowAddSource] = useState(false);
  const [showLeft, setShowLeft] = useState(true);
  const [showRight, setShowRight] = useState(true);
  const [mobilePane, setMobilePane] = useState<MobilePane>("chat");
  const [isDesktop, setIsDesktop] = useState(true);
  // Studio items & view modes
  const [studioItems, setStudioItems] = useState<CourseStudioItem[]>([]);
  const [loadingStudio, setLoadingStudio] = useState(true);
  const [generatingKind, setGeneratingKind] = useState<string | null>(null);
  const [studioError, setStudioError] = useState<string | null>(null);
  const [showFlashcardsModal, setShowFlashcardsModal] = useState(false);
  const [showAudioModal, setShowAudioModal] = useState(false);
  const [studioView, setStudioView] = useState<StudioViewMode>({ type: "home" });
  const [focusView, setFocusView] = useState<StudioViewMode | null>(null);
  // Cross-panel chat prompt trigger
  const [pendingPrompt, setPendingPrompt] = useState<{
    id: number;
    text: string;
  } | null>(null);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  // Keyboard shortcuts: Ctrl/Cmd+[ toggle Sources, Ctrl/Cmd+] toggle Studio, Esc exit Focus
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && focusView) {
        setFocusView(null);
      } else if ((e.ctrlKey || e.metaKey) && e.key === "[") {
        e.preventDefault();
        setShowLeft((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key === "]") {
        e.preventDefault();
        setShowRight((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [focusView]);
  const refreshCourse = useCallback(async () => {
    try {
      const res = await getCourseDetailApi(course.id);
      setCourse(res.course);
    } catch {
      // keep existing state on transient error
    }
  }, [course.id]);
  const handleToggleLearningMode = useCallback(
    async (nextMode: LearningMode) => {
      setCourse((prev) => ({ ...prev, learningMode: nextMode }));
      try {
        const res = await updateCourseApi(course.id, { learningMode: nextMode });
        if (res.course) setCourse(res.course);
      } catch {
        void refreshCourse();
      }
    },
    [course.id, refreshCourse]
  );
  const stage=useNotebookStage(course,refreshCourse,setSelectedDocIds,setMobilePane,setShowLeft,setShowRight);
  const {open,switchTo}=stage;
  const refreshStudio = useCallback(async () => {
    try {
      const res = await listCourseStudioItemsApi(course.id);
      setStudioItems(res.items);
    } catch {
      // non-fatal
    } finally {
      setLoadingStudio(false);
    }
  }, [course.id]);
  useEffect(() => {
    setLoadingStudio(true);
    void refreshStudio();
    window.addEventListener("pw-studio",refreshStudio);return ()=>window.removeEventListener("pw-studio",refreshStudio);
  }, [refreshStudio]);
  const triggerChatPrompt = useCallback((text: string) => {
    setFocusView(null);
    switchTo("chat");setMobilePane("chat");
    setPendingPrompt({ id: Date.now(), text });
  }, [switchTo]);
  const handleInspectCitation = useCallback((citation: CrossDocCitation) => {
    setFocusView(null);open({
      documentId: citation.documentId,
      unitIndex: citation.unitIndex,
      query: citation.snippet,
    });
  }, [open]);
  const handleToggleDoc = (docId: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };
  const handleToggleAllDocs = () => {
    if (selectedDocIds.length === course.documents.length) {
      setSelectedDocIds([]);
    } else {
      setSelectedDocIds(course.documents.map((d) => d.id));
    }
  };
  const handlePinToStudio = async (payload: {
    title: string;
    contentMarkdown: string;
    citations: CrossDocCitation[];
  }) => {
    setStudioError(null);
    try {
      const res = await createCourseStudioNoteApi(course.id, {
        title: payload.title,
        contentMarkdown: payload.contentMarkdown,
        sourceDocIds: payload.citations.length?[...new Set(payload.citations.map(c=>c.documentId))]:selectedDocIds,
        citations: payload.citations.slice(0,20),
        isPinned: true,
      });
      setStudioItems((prev) => [res.item, ...prev]);
      setShowRight(true);
    } catch (err) {
      setStudioError(
        err instanceof Error ? err.message : "Failed to pin note to Studio"
      );
      throw err;
    }
  };
  const handleCreateBlankNote = async () => {
    setStudioError(null);
    try {
      const res = await createCourseStudioNoteApi(course.id, {
        title: locale === "vi" ? "Ghi chú môn học mới" : "Untitled Study Note",
        contentMarkdown: "",
        sourceDocIds: selectedDocIds,
        citations: [],
        isPinned: false,
      });
      setStudioItems((prev) => [res.item, ...prev]);
      setStudioView({ type: "item", itemId: res.item.id });
    } catch (err) {
      setStudioError(
        err instanceof Error ? err.message : "Failed to create study note"
      );
    }
  };
  const handleUpdateStudioItem = async (
    itemId: string,
    updates: { title?: string; contentMarkdown?: string; isPinned?: boolean }
  ) => {
    setStudioError(null);
    try {
      const res = await updateCourseStudioItemApi(course.id, itemId, updates);
      setStudioItems((prev) =>
        prev.map((it) => (it.id === itemId ? res.item : it))
      );
    } catch (err) {
      setStudioError(
        err instanceof Error ? err.message : "Failed to update studio item"
      );
      throw err;
    }
  };
  const handleDeleteStudioItem = async (itemId: string) => {
    setStudioError(null);
    try {
      await deleteCourseStudioItemApi(course.id, itemId);
      setStudioItems((prev) => prev.filter((it) => it.id !== itemId));
      if (focusView?.type === "item" && focusView.itemId === itemId) {
        setFocusView(null);
      }
    } catch (err) {
      setStudioError(
        err instanceof Error ? err.message : "Failed to delete studio item"
      );
      throw err;
    }
  };
  const handleOverviewUpdated = (overview: CourseOverview) => {
    setCourse((prev) => ({ ...prev, overview }));
  };
  const [generate,configure]=useState<StudioGeneratableKind|null>(null);
  const handleGenerateStudioArtifact=async(kind:StudioGeneratableKind)=>configure(kind);
  const runStudio=async(input:import("../schemas").GenerateStudioArtifactInput)=>{
    setGeneratingKind(input.kind);
    setStudioError(null);
    try {
      const res = await generateStudioArtifactApi(course.id,input);
      setStudioItems((prev) => [res.item, ...prev]);
      setStudioView({ type: "item", itemId: res.item.id });
    } catch (err) {
      setStudioError(
        err instanceof Error ? err.message : "Failed to generate artifact"
      );
    } finally {
      setGeneratingKind(null);
    }
  };
  const handleConvertStudioToSource = async (itemId: string) => {
    setStudioError(null);
    try {
      const res = await convertStudioItemToSourceApi(course.id, itemId);
      setStudioItems((prev) =>
        prev.map((it) => (it.id === itemId ? res.item : it))
      );
      setCourse(res.course);
      setSelectedDocIds((prev) =>
        prev.includes(res.documentId) ? prev : [...prev, res.documentId]
      );
    } catch (err) {
      setStudioError(
        err instanceof Error ? err.message : "Failed to convert to source"
      );
      throw err;
    }
  };
  const handleExportStudioToNotes = async (itemId: string) => {
    setStudioError(null);
    try {
      const res = await exportStudioItemToVaultNotesApi(course.id, itemId);
      setStudioItems((prev) =>
        prev.map((it) => (it.id === itemId ? res.item : it))
      );
    } catch (err) {
      setStudioError(
        err instanceof Error ? err.message : "Failed to export to notes"
      );
      throw err;
    }
  };
  const handleAskWeakSpot = (ws: CourseWeakSpotItem) => {
    setSelectedDocIds([ws.documentId]);triggerChatPrompt(
      locale === "vi"
        ? `Hãy giảng lại thật rõ ràng và trực quan phần "${ws.documentTitle} · ${ws.unitLabel}"${ws.missedTopics.length ? ` (đặc biệt các ý mình hay sai: ${ws.missedTopics.slice(0, 3).join(", ")})` : ""}, sau đó đặt 2 câu hỏi kiểm tra nhanh.`
        : `Re-explain "${ws.documentTitle} · ${ws.unitLabel}" clearly and intuitively${ws.missedTopics.length ? ` (especially: ${ws.missedTopics.slice(0, 3).join(", ")})` : ""}, then quiz me with 2 quick check questions.`
    );
  };
  const [range,setRange]=useState<[number,number]>();
  useEffect(()=>{if(focusView?.type!=="exam")setRange(undefined)},[focusView]);
  const handleDrillWeakSpotExam = (ws: CourseWeakSpotItem) => {
    setRange([ws.unitIndex,ws.unitIndex]);setSelectedDocIds([ws.documentId]);
    setFocusView({ type: "exam" });
  };
  const daysLeft = computeDaysLeft(course.examDate);
  const sourcesNode = (
    <CourseSourcesPane
      course={course}
      selectedDocIds={selectedDocIds}
      onToggleDoc={handleToggleDoc}
      onToggleAll={handleToggleAllDocs}
      onOpenAddModal={() => setShowAddSource(true)}
      inspectTarget={null} updated={stage.updated}
      onInspectSource={open}
      onAskQuestion={triggerChatPrompt}
    />
  );
  const handleCourseUiAction = useCallback(
    (action: WorkspaceUiAction) => {
      if (action.kind === "course_open_passage") {
        setFocusView(null);
        open(
          {
            documentId: action.documentId,
            unitIndex: action.unitIndex,
            query: action.query,
          },
          action.compareDocumentId
            ? {
                documentId: action.compareDocumentId,
                unitIndex: action.compareUnitIndex ?? 1,
                query: action.query,
              }
            : undefined
        );
      } else if (action.kind === "course_open_studio_view") {
        const nextView: StudioViewMode =
          action.view === "item" && action.itemId
            ? { type: "item", itemId: action.itemId }
            : action.view === "exam"
              ? { type: "exam" }
              : action.view === "mastery"
                ? { type: "mastery" }
                : { type: "home" };
        setShowRight(true);
        setStudioView(nextView);
        if (action.focus && nextView.type !== "home") {
          setFocusView(nextView);
        }
      }
    },
    [open]
  );
  const handleCourseStudioSaved = useCallback(
    (itemId?: string) => {
      void refreshStudio();
      setShowRight(true);
      if (itemId) {
        setStudioView({ type: "item", itemId });
      }
    },
    [refreshStudio]
  );
  const chatNode = (
    <CourseChatPanel
      course={course}
      selectedDocIds={selectedDocIds}
      pendingPrompt={pendingPrompt}
      onPendingPromptConsumed={() => setPendingPrompt(null)}
      onOverviewUpdated={handleOverviewUpdated}
      onInspectCitation={handleInspectCitation}
      onPinToStudio={handlePinToStudio}
      onCourseUiAction={handleCourseUiAction}
      onCourseStudioSaved={handleCourseStudioSaved}
    />
  );
  const renderExamPanel = () => (
    <CourseExamPanel unitRange={range}
      courseId={course.id}
      selectedDocIds={selectedDocIds}
      hasDocuments={course.documents.length > 0}
      active={studioView.type === "exam" || focusView?.type === "exam"}
      onSubmitted={() => void refreshCourse()}
      onInspectCitation={(c) => {
        setFocusView(null);
        handleInspectCitation(c);
      }}
    />
  );
  const renderMasteryPanel = () => (
    <CourseMasteryPanel
      inspect={(a,b)=>{setFocusView(null);open({documentId:a.documentId,unitIndex:a.unitIndex,query:a.snippet},b?{documentId:b.documentId,unitIndex:b.unitIndex,query:b.snippet}:undefined)}}
      ask={(q,ids)=>{setSelectedDocIds([...new Set(ids)]);triggerChatPrompt(q)}}
      exam={(id,start,end)=>{setRange([start,end]);setSelectedDocIds([id]);setFocusView({type:"exam"})}}
      course={course}
      onAskWeakSpot={handleAskWeakSpot}
      onDrillWeakSpotExam={handleDrillWeakSpotExam}
    />
  );
  const { studioNode, renderStudioItemViewer } = createStudioPane({
    course, setFocusView, setStudioView, handleDeleteStudioItem, handleConvertStudioToSource,
    handleExportStudioToNotes, handleInspectCitation, triggerChatPrompt,
    handleUpdateStudioItem, studioError, setStudioError, studioItems, loadingStudio,
    generatingKind, studioView, focusView, handleCreateBlankNote,
    handleGenerateStudioArtifact, setShowFlashcardsModal, setShowAudioModal, renderExamPanel,
    renderMasteryPanel,
  });
  return (
    <div {...stage.dragProps} className="relative flex flex-1 flex-col overflow-hidden">
      {stage.dragging&&<div className="pointer-events-none absolute inset-2 z-50 grid place-items-center rounded-xl border-2 border-dashed bg-[var(--bg-elevated)] opacity-90">{t("nbDrop")}</div>}
      {stage.status&&<button className="text-xs" onClick={()=>stage.report("")}>{stage.status}</button>}
      {generate&&<StudioGenerateModal kind={generate} course={course} selected={selectedDocIds} close={()=>configure(null)} run={runStudio}/>}
      <CourseHeader {...{
        course, daysLeft, locale, setShowLeft, showLeft, t, setShowRight:stage.active&&!stage.hidden?()=>switchTo(stage.side==="chat"?"studio":"chat"):setShowRight,showRight:stage.active&&!stage.hidden?stage.side==="studio":showRight,
        onToggleLearningMode: (m) => void handleToggleLearningMode(m),
      }} />
      {!isDesktop&&<NotebookMobileTabs {...{mobilePane,setMobilePane,count:studioItems.length,sources:course.documents.length,stage:!!stage.active&&!stage.hidden}}/>}
      {/* Main 3-Pane Workspace */}
      <CoursePanes {...{
        stage,stageNode:<CourseDocumentStage stage={stage} course={course} pin={handlePinToStudio} ask={(s,id)=>{setSelectedDocIds([id]);triggerChatPrompt(s)}}/>,
        isDesktop, showLeft, sourcesNode, chatNode, showRight, studioNode, mobilePane,
      }} />
      {/* Focus Overlay Modal (for Exam, Mastery, or Expanded Studio Items) */}
      <CourseOverlays {...{
        focusView, setFocusView, t, renderExamPanel, renderMasteryPanel, studioItems,
        renderStudioItemViewer, showAddSource, course, setShowAddSource, setCourse,
        setSelectedDocIds, showFlashcardsModal, selectedDocIds, setShowFlashcardsModal,
        refreshCourse, showAudioModal, setShowAudioModal, setStudioItems, setStudioView,
        setShowRight,
      }} />
    </div>
  );
}
