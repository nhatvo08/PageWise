"use client";

import { useCallback, useEffect, useState } from "react";
import { BookOpen, MessageSquare, Sparkles } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  convertStudioItemToSourceApi, createCourseStudioNoteApi, deleteCourseStudioItemApi,
  exportStudioItemToVaultNotesApi, generateStudioArtifactApi, getCourseDetailApi,
  listCourseStudioItemsApi, updateCourseStudioItemApi,
} from "../api";
import type {
  CourseDetail, CourseOverview, CourseStudioItem, CourseWeakSpotItem, CrossDocCitation,
  StudioGeneratableKind,
} from "../schemas";
import { CourseChatPanel } from "./CourseChatPanel";
import { CourseExamPanel } from "./CourseExamPanel";
import { CourseMasteryPanel } from "./CourseMasteryPanel";
import { CourseSourcesPane } from "./CourseSourcesPane";
import { type StudioViewMode } from "./CourseStudioPane";
import type { SourceInspectionTarget } from "./SourceGuideViewer";
import { createStudioPane } from "./createStudioPane";
import { CourseHeader } from "./CourseHeader";
import { CoursePanes } from "./CoursePanes";
import { CourseOverlays } from "./CourseOverlays";

export type MobilePane = "sources" | "chat" | "studio";

function computeDaysLeft(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const target = new Date(`${dateStr}T00:00:00`).getTime();
  if (Number.isNaN(target)) return null;
  const today = new Date();
  const todayStart = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  ).getTime();
  return Math.ceil((target - todayStart) / 86_400_000);
}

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
  const [inspectTarget, setInspectTarget] =
    useState<SourceInspectionTarget | null>(null);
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
  }, [refreshStudio]);

  const triggerChatPrompt = useCallback((text: string) => {
    setFocusView(null);
    setMobilePane("chat");
    setPendingPrompt({ id: Date.now(), text });
  }, []);

  const handleInspectCitation = useCallback((citation: CrossDocCitation) => {
    setShowLeft(true);
    setMobilePane("sources");
    setInspectTarget({
      documentId: citation.documentId,
      unitIndex: citation.unitIndex,
      query: citation.snippet,
    });
  }, []);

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
        sourceDocIds: selectedDocIds,
        citations: payload.citations,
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

  const handleGenerateStudioArtifact = async (kind: StudioGeneratableKind) => {
    if (generatingKind) return;
    if (selectedDocIds.length === 0) {
      setStudioError(
        locale === "vi"
          ? "Hãy chọn ít nhất 1 nguồn ở cột trái trước khi tạo học liệu."
          : "Select at least 1 source on the left before generating."
      );
      return;
    }
    setGeneratingKind(kind);
    setStudioError(null);
    try {
      const res = await generateStudioArtifactApi(course.id, {
        kind,
        documentIds: selectedDocIds,
        customInstructions: "",
        locale,
      });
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
    triggerChatPrompt(
      locale === "vi"
        ? `Hãy giảng lại thật rõ ràng và trực quan phần "${ws.documentTitle} · ${ws.unitLabel}"${ws.missedTopics.length ? ` (đặc biệt các ý mình hay sai: ${ws.missedTopics.slice(0, 3).join(", ")})` : ""}, sau đó đặt 2 câu hỏi kiểm tra nhanh.`
        : `Re-explain "${ws.documentTitle} · ${ws.unitLabel}" clearly and intuitively${ws.missedTopics.length ? ` (especially: ${ws.missedTopics.slice(0, 3).join(", ")})` : ""}, then quiz me with 2 quick check questions.`
    );
  };

  const handleDrillWeakSpotExam = (ws: CourseWeakSpotItem) => {
    setSelectedDocIds([ws.documentId]);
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
      inspectTarget={inspectTarget}
      onInspectSource={setInspectTarget}
      onAskQuestion={triggerChatPrompt}
    />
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
    />
  );

  const renderExamPanel = () => (
    <CourseExamPanel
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
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Compact Notebook Header */}
      <CourseHeader {...{
        course, daysLeft, locale, setShowLeft, showLeft, t, setShowRight, showRight,
      }} />

      {/* Mobile Pane Switcher */}
      {!isDesktop && (
        <div
          className="grid grid-cols-3 border-b p-1 text-xs"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {(
            [
              {
                id: "sources" as const,
                label: `${t("nbSources")} (${course.documents.length})`,
                icon: BookOpen,
              },
              { id: "chat" as const, label: t("nbChat"), icon: MessageSquare },
              {
                id: "studio" as const,
                label: `${t("nbStudio")} (${studioItems.length})`,
                icon: Sparkles,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = mobilePane === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMobilePane(tab.id)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg py-2 font-semibold cursor-pointer"
                style={{
                  backgroundColor: active
                    ? "var(--bg-elevated)"
                    : "transparent",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Main 3-Pane Workspace */}
      <CoursePanes {...{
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
