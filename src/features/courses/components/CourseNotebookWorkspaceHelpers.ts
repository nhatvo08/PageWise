"use client";

import type React from "react";
import { useCallback, useEffect, useState } from "react";
import type { LearningMode } from "@/contracts";
import type { WorkspaceUiAction } from "@/features/chat";
import {
  convertStudioItemToSourceApi,
  createCourseStudioNoteApi,
  deleteCourseStudioItemApi,
  exportStudioItemToVaultNotesApi,
  generateStudioArtifactApi,
  listCourseStudioItemsApi,
  updateCourseApi,
  updateCourseStudioItemApi,
} from "../api";
import type {
  CourseDetail,
  CourseOverview,
  CourseStudioItem,
  CourseWeakSpotItem,
  CrossDocCitation,
  GenerateStudioArtifactInput,
  StudioGeneratableKind,
} from "../schemas";
export type MobilePane = "stage" | "sources" | "chat" | "studio";
import type { StudioViewMode } from "./CourseStudioPane";
import type { SourceInspectionTarget } from "./SourceGuideViewer";

export function useIsDesktopMedia() {
  const [isDesktop, setIsDesktop] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return isDesktop;
}

export function useWorkspaceKeyboardShortcuts(
  focusView: StudioViewMode | null,
  setFocusView: React.Dispatch<React.SetStateAction<StudioViewMode | null>>,
  setShowLeft: React.Dispatch<React.SetStateAction<boolean>>,
  setShowRight: React.Dispatch<React.SetStateAction<boolean>>
) {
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
  }, [focusView, setFocusView, setShowLeft, setShowRight]);
}

async function runWithStudioError<T>(
  setStudioError: React.Dispatch<React.SetStateAction<string | null>>,
  fallback: string,
  fn: () => Promise<T>,
  rethrow = true
): Promise<T | undefined> {
  setStudioError(null);
  try {
    return await fn();
  } catch (err) {
    setStudioError(err instanceof Error ? err.message : fallback);
    if (rethrow) throw err;
    return undefined;
  }
}

interface UseCourseStudioActionsArgs {
  courseId: string;
  locale: string;
  selectedDocIds: string[];
  setCourse: React.Dispatch<React.SetStateAction<CourseDetail>>;
  setSelectedDocIds: React.Dispatch<React.SetStateAction<string[]>>;
  setShowRight: React.Dispatch<React.SetStateAction<boolean>>;
}

export function useCourseStudioActions({
  courseId,
  locale,
  selectedDocIds,
  setCourse,
  setSelectedDocIds,
  setShowRight,
}: UseCourseStudioActionsArgs) {
  const [studioItems, setStudioItems] = useState<CourseStudioItem[]>([]);
  const [loadingStudio, setLoadingStudio] = useState(true);
  const [generatingKind, setGeneratingKind] = useState<string | null>(null);
  const [studioError, setStudioError] = useState<string | null>(null);
  const [studioView, setStudioView] = useState<StudioViewMode>({ type: "home" });
  const [focusView, setFocusView] = useState<StudioViewMode | null>(null);
  const [generate, configure] = useState<StudioGeneratableKind | null>(null);

  const refreshStudio = useCallback(async () => {
    try {
      const res = await listCourseStudioItemsApi(courseId);
      setStudioItems(res.items);
    } catch {
      // non-fatal
    } finally {
      setLoadingStudio(false);
    }
  }, [courseId]);

  useEffect(() => {
    setLoadingStudio(true);
    void refreshStudio();
    window.addEventListener("pw-studio", refreshStudio);
    return () => window.removeEventListener("pw-studio", refreshStudio);
  }, [refreshStudio]);

  const handlePinToStudio = (payload: {
    title: string;
    contentMarkdown: string;
    citations: CrossDocCitation[];
  }) =>
    runWithStudioError(setStudioError, "Failed to pin note to Studio", async () => {
      const res = await createCourseStudioNoteApi(courseId, {
        title: payload.title,
        contentMarkdown: payload.contentMarkdown,
        sourceDocIds: payload.citations.length
          ? [...new Set(payload.citations.map((c) => c.documentId))]
          : selectedDocIds,
        citations: payload.citations.slice(0, 20),
        isPinned: true,
      });
      setStudioItems((prev) => [res.item, ...prev]);
      setShowRight(true);
    });

  const handleCreateBlankNote = () =>
    runWithStudioError(
      setStudioError,
      "Failed to create study note",
      async () => {
        const res = await createCourseStudioNoteApi(courseId, {
          title: locale === "vi" ? "Ghi chú môn học mới" : "Untitled Study Note",
          contentMarkdown: "",
          sourceDocIds: selectedDocIds,
          citations: [],
          isPinned: false,
        });
        setStudioItems((prev) => [res.item, ...prev]);
        setStudioView({ type: "item", itemId: res.item.id });
      },
      false
    );

  const handleUpdateStudioItem = (
    itemId: string,
    updates: { title?: string; contentMarkdown?: string; isPinned?: boolean }
  ) =>
    runWithStudioError(setStudioError, "Failed to update studio item", async () => {
      const res = await updateCourseStudioItemApi(courseId, itemId, updates);
      setStudioItems((prev) => prev.map((it) => (it.id === itemId ? res.item : it)));
    });

  const handleDeleteStudioItem = (itemId: string) =>
    runWithStudioError(setStudioError, "Failed to delete studio item", async () => {
      await deleteCourseStudioItemApi(courseId, itemId);
      setStudioItems((prev) => prev.filter((it) => it.id !== itemId));
      if (focusView?.type === "item" && focusView.itemId === itemId) {
        setFocusView(null);
      }
    });

  const handleGenerateStudioArtifact = async (kind: StudioGeneratableKind) => configure(kind);

  const runStudio = async (input: GenerateStudioArtifactInput) => {
    setGeneratingKind(input.kind);
    try {
      await runWithStudioError(
        setStudioError,
        "Failed to generate artifact",
        async () => {
          const res = await generateStudioArtifactApi(courseId, input);
          setStudioItems((prev) => [res.item, ...prev]);
          setStudioView({ type: "item", itemId: res.item.id });
        },
        false
      );
    } finally {
      setGeneratingKind(null);
    }
  };

  const handleConvertStudioToSource = (itemId: string) =>
    runWithStudioError(setStudioError, "Failed to convert to source", async () => {
      const res = await convertStudioItemToSourceApi(courseId, itemId);
      setStudioItems((prev) => prev.map((it) => (it.id === itemId ? res.item : it)));
      setCourse(res.course);
      setSelectedDocIds((prev) =>
        prev.includes(res.documentId) ? prev : [...prev, res.documentId]
      );
    });

  const handleExportStudioToNotes = (itemId: string) =>
    runWithStudioError(setStudioError, "Failed to export to notes", async () => {
      const res = await exportStudioItemToVaultNotesApi(courseId, itemId);
      setStudioItems((prev) => prev.map((it) => (it.id === itemId ? res.item : it)));
    });

  return {
    studioItems,
    setStudioItems,
    loadingStudio,
    generatingKind,
    studioError,
    setStudioError,
    studioView,
    setStudioView,
    focusView,
    setFocusView,
    generate,
    configure,
    refreshStudio,
    handlePinToStudio,
    handleCreateBlankNote,
    handleUpdateStudioItem,
    handleDeleteStudioItem,
    handleGenerateStudioArtifact,
    runStudio,
    handleConvertStudioToSource,
    handleExportStudioToNotes,
  };
}

export function useCourseWorkspaceHandlers(opts: {
  course: CourseDetail;
  setCourse: React.Dispatch<React.SetStateAction<CourseDetail>>;
  selectedDocIds: string[];
  setSelectedDocIds: React.Dispatch<React.SetStateAction<string[]>>;
  locale: string;
  setFocusView: React.Dispatch<React.SetStateAction<StudioViewMode | null>>;
  setStudioView: React.Dispatch<React.SetStateAction<StudioViewMode>>;
  setShowRight: React.Dispatch<React.SetStateAction<boolean>>;
  setMobilePane: React.Dispatch<React.SetStateAction<MobilePane>>;
  setPendingPrompt: React.Dispatch<React.SetStateAction<{ id: number; text: string } | null>>;
  setRange: React.Dispatch<React.SetStateAction<[number, number] | undefined>>;
  refreshCourse: () => Promise<void>;
  refreshStudio: () => Promise<void>;
  open: (target: SourceInspectionTarget, compare?: SourceInspectionTarget) => void;
  switchTo: (side: "chat" | "studio") => void;
}) {
  const {
    course,
    setCourse,
    selectedDocIds,
    setSelectedDocIds,
    locale,
    setFocusView,
    setStudioView,
    setShowRight,
    setMobilePane,
    setPendingPrompt,
    setRange,
    refreshCourse,
    refreshStudio,
    open,
    switchTo,
  } = opts;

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
    [course.id, refreshCourse, setCourse]
  );

  const triggerChatPrompt = useCallback(
    (text: string) => {
      setFocusView(null);
      switchTo("chat");
      setMobilePane("chat");
      setPendingPrompt({ id: Date.now(), text });
    },
    [setFocusView, setMobilePane, setPendingPrompt, switchTo]
  );

  const handleInspectCitation = useCallback(
    (citation: CrossDocCitation) => {
      setFocusView(null);
      open({
        documentId: citation.documentId,
        unitIndex: citation.unitIndex,
        query: citation.snippet,
      });
    },
    [open, setFocusView]
  );

  const handleToggleDoc = (docId: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleToggleAllDocs = () => {
    setSelectedDocIds(
      selectedDocIds.length === course.documents.length
        ? []
        : course.documents.map((d) => d.id)
    );
  };

  const handleOverviewUpdated = (overview: CourseOverview) => {
    setCourse((prev) => ({ ...prev, overview }));
  };

  const handleAskWeakSpot = (ws: CourseWeakSpotItem) => {
    setSelectedDocIds([ws.documentId]);
    triggerChatPrompt(
      locale === "vi"
        ? `Hãy giảng lại thật rõ ràng và trực quan phần "${ws.documentTitle} · ${ws.unitLabel}"${ws.missedTopics.length ? ` (đặc biệt các ý mình hay sai: ${ws.missedTopics.slice(0, 3).join(", ")})` : ""}, sau đó đặt 2 câu hỏi kiểm tra nhanh.`
        : `Re-explain "${ws.documentTitle} · ${ws.unitLabel}" clearly and intuitively${ws.missedTopics.length ? ` (especially: ${ws.missedTopics.slice(0, 3).join(", ")})` : ""}, then quiz me with 2 quick check questions.`
    );
  };

  const handleDrillWeakSpotExam = (ws: CourseWeakSpotItem) => {
    setRange([ws.unitIndex, ws.unitIndex]);
    setSelectedDocIds([ws.documentId]);
    setFocusView({ type: "exam" });
  };

  const handleCourseUiAction = useCallback(
    (action: WorkspaceUiAction) => {
      if (action.kind === "course_open_passage") {
        setFocusView(null);
        open(
          { documentId: action.documentId, unitIndex: action.unitIndex, query: action.query },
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
        if (action.focus && nextView.type !== "home") setFocusView(nextView);
      }
    },
    [open, setFocusView, setShowRight, setStudioView]
  );

  const handleCourseStudioSaved = useCallback(
    (itemId?: string) => {
      void refreshStudio();
      setShowRight(true);
      if (itemId) setStudioView({ type: "item", itemId });
    },
    [refreshStudio, setShowRight, setStudioView]
  );

  return {
    handleToggleLearningMode,
    triggerChatPrompt,
    handleInspectCitation,
    handleToggleDoc,
    handleToggleAllDocs,
    handleOverviewUpdated,
    handleAskWeakSpot,
    handleDrillWeakSpotExam,
    handleCourseUiAction,
    handleCourseStudioSaved,
  };
}
