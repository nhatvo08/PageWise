"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  GripVertical,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Sparkles,
  X,
} from "lucide-react";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { useApp } from "@/components/providers/AppProvider";
import {
  convertStudioItemToSourceApi,
  createCourseStudioNoteApi,
  deleteCourseStudioItemApi,
  exportStudioItemToVaultNotesApi,
  generateStudioArtifactApi,
  getCourseDetailApi,
  listCourseStudioItemsApi,
  updateCourseStudioItemApi,
} from "../api";
import type {
  CourseDetail,
  CourseOverview,
  CourseStudioItem,
  CourseWeakSpotItem,
  CrossDocCitation,
  StudioGeneratableKind,
} from "../schemas";
import { AddSourceModal } from "./AddSourceModal";
import { AudioOverviewModal } from "./AudioOverviewModal";
import { AudioOverviewPlayer } from "./AudioOverviewPlayer";
import { CourseChatPanel } from "./CourseChatPanel";
import { CourseExamPanel } from "./CourseExamPanel";
import { CourseMasteryPanel } from "./CourseMasteryPanel";
import { CourseSourcesPane } from "./CourseSourcesPane";
import { CourseStudioPane, type StudioViewMode } from "./CourseStudioPane";
import type { SourceInspectionTarget } from "./SourceGuideViewer";
import { StudioArtifactViewer } from "./StudioArtifactViewer";
import { StudioFlashcardModal } from "./StudioFlashcardModal";

const NOTEBOOK_LAYOUT_KEY = "pw_course_notebook_layout_v1";

type MobilePane = "sources" | "chat" | "studio";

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

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Compact Notebook Header */}
      <header
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 sm:px-4 py-2"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            href="/courses"
            className="rounded-lg border p-1.5 hover:opacity-80 shrink-0"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <span
            className="h-3 w-3 rounded-full shrink-0"
            style={{ backgroundColor: course.color }}
          />
          <h1 className="text-sm sm:text-base font-bold truncate">
            {course.title}
          </h1>
          {daysLeft !== null && (
            <span
              className="hidden md:inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor:
                  daysLeft <= 7
                    ? "rgba(217, 119, 6, 0.14)"
                    : "var(--accent-soft)",
                color: daysLeft <= 7 ? "#d97706" : "var(--accent)",
              }}
            >
              <Calendar className="h-3 w-3" />
              {daysLeft >= 0
                ? locale === "vi"
                  ? `Còn ${daysLeft} ngày thi`
                  : `${daysLeft}d to exam`
                : locale === "vi"
                  ? "Đã qua ngày thi"
                  : "Past exam"}
            </span>
          )}
        </div>

        {/* Desktop Pane Toggles */}
        <div className="hidden lg:flex items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setShowLeft((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer"
            style={{
              backgroundColor: showLeft
                ? "var(--accent-soft)"
                : "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: showLeft ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            {showLeft ? (
              <PanelLeftClose className="h-3.5 w-3.5" />
            ) : (
              <PanelLeftOpen className="h-3.5 w-3.5" />
            )}
            <span>{t("nbSources")}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowRight((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer"
            style={{
              backgroundColor: showRight
                ? "var(--accent-soft)"
                : "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: showRight ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            {showRight ? (
              <PanelRightClose className="h-3.5 w-3.5" />
            ) : (
              <PanelRightOpen className="h-3.5 w-3.5" />
            )}
            <span>{t("nbStudio")}</span>
          </button>
        </div>
      </header>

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
      <div className="flex-1 overflow-hidden p-2 sm:p-3">
        {isDesktop ? (
          <PanelGroup
            direction="horizontal"
            autoSaveId={NOTEBOOK_LAYOUT_KEY}
            className="h-full"
          >
            {showLeft && (
              <>
                <Panel
                  id="sources"
                  order={1}
                  defaultSize={24}
                  minSize={18}
                  maxSize={38}
                  className="h-full"
                >
                  <div
                    className="h-full rounded-2xl border overflow-hidden"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {sourcesNode}
                  </div>
                </Panel>
                <PanelResizeHandle className="mx-1 flex w-2 items-center justify-center cursor-col-resize opacity-40 hover:opacity-100">
                  <GripVertical className="h-4 w-4" />
                </PanelResizeHandle>
              </>
            )}

            <Panel id="chat" order={2} defaultSize={46} minSize={30} className="h-full">
              <div
                className="h-full rounded-2xl border overflow-hidden"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {chatNode}
              </div>
            </Panel>

            {showRight && (
              <>
                <PanelResizeHandle className="mx-1 flex w-2 items-center justify-center cursor-col-resize opacity-40 hover:opacity-100">
                  <GripVertical className="h-4 w-4" />
                </PanelResizeHandle>
                <Panel
                  id="studio"
                  order={3}
                  defaultSize={30}
                  minSize={22}
                  maxSize={42}
                  className="h-full"
                >
                  <div
                    className="h-full rounded-2xl border overflow-hidden"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {studioNode}
                  </div>
                </Panel>
              </>
            )}
          </PanelGroup>
        ) : (
          <div
            className="h-full rounded-2xl border overflow-hidden"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {mobilePane === "sources" && sourcesNode}
            {mobilePane === "chat" && chatNode}
            {mobilePane === "studio" && studioNode}
          </div>
        )}
      </div>

      {/* Focus Overlay Modal (for Exam, Mastery, or Expanded Studio Items) */}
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
    </div>
  );
}
