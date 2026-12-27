"use client";
import { useCallback, useEffect, useState } from "react";
import { useNotebookStage } from "./useNotebookStage";
import { useApp } from "@/components/providers/AppProvider";
import { getCourseDetailApi } from "../api";
import type { CourseDetail } from "../schemas";
import {
  useCourseStudioActions,
  useCourseWorkspaceHandlers,
  useIsDesktopMedia,
  useWorkspaceKeyboardShortcuts,
  type MobilePane,
} from "./CourseNotebookWorkspaceHelpers";
import { CourseNotebookWorkspaceView } from "./CourseNotebookWorkspaceParts";

export type { MobilePane };

interface CourseNotebookWorkspaceProps {
  initialCourse: CourseDetail;
}

export function CourseNotebookWorkspace({ initialCourse }: CourseNotebookWorkspaceProps) {
  const { locale, t } = useApp();
  const [course, setCourse] = useState<CourseDetail>(initialCourse);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>(() =>
    initialCourse.documents.map((d) => d.id)
  );
  const [showAddSource, setShowAddSource] = useState(false);
  const [showLeft, setShowLeft] = useState(true);
  const [showRight, setShowRight] = useState(true);
  const [mobilePane, setMobilePane] = useState<MobilePane>("chat");
  const [showFlashcardsModal, setShowFlashcardsModal] = useState(false);
  const [showAudioModal, setShowAudioModal] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState<{ id: number; text: string } | null>(null);
  const [range, setRange] = useState<[number, number]>();

  const isDesktop = useIsDesktopMedia();
  const refreshCourse = useCallback(async () => {
    try {
      const res = await getCourseDetailApi(course.id);
      setCourse(res.course);
    } catch {
      // keep existing state on transient error
    }
  }, [course.id]);

  const studio = useCourseStudioActions({
    courseId: course.id,
    locale,
    selectedDocIds,
    setCourse,
    setSelectedDocIds,
    setShowRight,
  });
  const { setFocusView, setStudioView, focusView, refreshStudio } = studio;

  useWorkspaceKeyboardShortcuts(focusView, setFocusView, setShowLeft, setShowRight);

  useEffect(() => {
    if (focusView?.type !== "exam") setRange(undefined);
  }, [focusView]);

  const stage = useNotebookStage(
    course,
    refreshCourse,
    setSelectedDocIds,
    setMobilePane,
    setShowLeft,
    setShowRight
  );
  const { open, switchTo } = stage;

  const handlers = useCourseWorkspaceHandlers({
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
  });

  return (
    <CourseNotebookWorkspaceView
      course={course}
      setCourse={setCourse}
      selectedDocIds={selectedDocIds}
      setSelectedDocIds={setSelectedDocIds}
      locale={locale}
      t={t}
      isDesktop={isDesktop}
      showLeft={showLeft}
      setShowLeft={setShowLeft}
      showRight={showRight}
      setShowRight={setShowRight}
      mobilePane={mobilePane}
      setMobilePane={setMobilePane}
      showAddSource={showAddSource}
      setShowAddSource={setShowAddSource}
      showFlashcardsModal={showFlashcardsModal}
      setShowFlashcardsModal={setShowFlashcardsModal}
      showAudioModal={showAudioModal}
      setShowAudioModal={setShowAudioModal}
      pendingPrompt={pendingPrompt}
      setPendingPrompt={setPendingPrompt}
      range={range}
      setRange={setRange}
      stage={stage}
      studio={studio}
      refreshCourse={refreshCourse}
      handlers={handlers}
      open={open}
      switchTo={switchTo}
    />
  );
}
