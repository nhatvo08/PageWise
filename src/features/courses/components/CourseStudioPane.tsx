"use client";

import React from "react";
import {
  BookMarked,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  Headphones,
  HelpCircle,
  Layers,
  Loader2,
  Maximize2,
  Network,
  Pin,
  Plus,
  Sparkles,
  StickyNote,
  Target,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type {
  CourseDetail,
  CourseStudioItem,
  CourseStudioItemKind,
  CrossDocCitation,
} from "../schemas";
import { StudioNoteEditor } from "./StudioNoteEditor";

export type StudioViewMode =
  | { type: "home" }
  | { type: "item"; itemId: string }
  | { type: "exam" }
  | { type: "mastery" };

interface CourseStudioPaneProps {
  course: CourseDetail;
  items: CourseStudioItem[];
  loadingItems: boolean;
  generatingKind?: string | null;
  viewMode: StudioViewMode;
  focusedItemId?: string | null;
  onCloseFocus?: () => void;
  onChangeView: (mode: StudioViewMode) => void;
  onOpenFocus: (mode: StudioViewMode) => void;
  onCreateBlankNote: () => Promise<void>;
  onUpdateItem: (
    itemId: string,
    updates: { title?: string; contentMarkdown?: string; isPinned?: boolean }
  ) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onInspectCitation: (citation: CrossDocCitation) => void;
  onGenerateStudioKind?: (kind: Exclude<CourseStudioItemKind, "note" | "audio">) => void;
  onOpenFlashcardsModal?: () => void;
  onOpenAudioModal?: () => void;
  renderCustomItemViewer?: (item: CourseStudioItem) => React.ReactNode;
  renderExamPanel: () => React.ReactNode;
  renderMasteryPanel: () => React.ReactNode;
}

export function kindIcon(kind: CourseStudioItemKind) {
  const cls = "h-3.5 w-3.5 shrink-0";
  switch (kind) {
    case "study_guide":
      return <BookMarked className={cls} />;
    case "briefing":
      return <FileText className={cls} />;
    case "faq":
      return <HelpCircle className={cls} />;
    case "comparison":
      return <FileSpreadsheet className={cls} />;
    case "mindmap":
      return <Network className={cls} />;
    case "audio":
      return <Headphones className={cls} />;
    default:
      return <StickyNote className={cls} />;
  }
}

export function CourseStudioPane({
  course,
  items,
  loadingItems,
  generatingKind,
  viewMode,
  focusedItemId = null,
  onCloseFocus,
  onChangeView,
  onOpenFocus,
  onCreateBlankNote,
  onUpdateItem,
  onDeleteItem,
  onInspectCitation,
  onGenerateStudioKind,
  onOpenFlashcardsModal,
  onOpenAudioModal,
  renderCustomItemViewer,
  renderExamPanel,
  renderMasteryPanel,
}: CourseStudioPaneProps) {
  const { locale, t } = useApp();
  const hasDocs = course.documents.length > 0;

  if (viewMode.type === "item") {
    const activeItem = items.find((i) => i.id === viewMode.itemId);
    if (activeItem) {
      if (focusedItemId && focusedItemId === activeItem.id) {
        return (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <div
              className="rounded-xl p-3"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              {kindIcon(activeItem.kind)}
            </div>
            <div className="space-y-1 max-w-[220px]">
              <div className="text-xs font-bold truncate">
                {activeItem.title}
              </div>
              <p
                className="text-[11px]"
                style={{ color: "var(--text-muted)" }}
              >
                {locale === "vi"
                  ? "Đang xem trong Chế độ Tập trung"
                  : "Viewing in Focus Mode"}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {onCloseFocus && (
                <button
                  type="button"
                  onClick={onCloseFocus}
                  className="rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-foreground)",
                  }}
                >
                  {t("nbExitFocus")}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onCloseFocus?.();
                  onChangeView({ type: "home" });
                }}
                className="rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                ← Studio
              </button>
            </div>
          </div>
        );
      }
      if (renderCustomItemViewer) {
        return <>{renderCustomItemViewer(activeItem)}</>;
      }
      return (
        <StudioNoteEditor
          item={activeItem}
          onBack={() => onChangeView({ type: "home" })}
          onExpandFocus={() => onOpenFocus(viewMode)}
          onSave={onUpdateItem}
          onDelete={async (id) => {
            await onDeleteItem(id);
            onChangeView({ type: "home" });
          }}
          onInspectCitation={onInspectCitation}
        />
      );
    }
  }

  if (viewMode.type === "exam" || viewMode.type === "mastery") {
    return (
      <div className="flex h-full flex-col overflow-hidden">
        <div
          className="flex items-center justify-between border-b px-3 py-2 text-xs"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <button
            type="button"
            onClick={() => onChangeView({ type: "home" })}
            className="rounded-lg px-2 py-1 font-medium cursor-pointer"
            style={{ backgroundColor: "var(--bg-secondary)" }}
          >
            ← Studio
          </button>
          <button
            type="button"
            onClick={() => onOpenFocus(viewMode)}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            <Maximize2 className="h-3 w-3" />
            <span>{t("nbFocusView")}</span>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          {viewMode.type === "exam" ? renderExamPanel() : renderMasteryPanel()}
        </div>
      </div>
    );
  }

  const generatorButtons: Array<{
    id: string;
    label: string;
    icon: React.ReactNode;
    accent?: string;
    disabled?: boolean;
    loading?: boolean;
    onClick: () => void;
  }> = [
    {
      id: "study_guide",
      label: t("nbToolStudyGuide"),
      icon: <BookMarked className="h-3.5 w-3.5" />,
      disabled: !hasDocs || !onGenerateStudioKind || Boolean(generatingKind),
      loading: generatingKind === "study_guide",
      onClick: () => onGenerateStudioKind?.("study_guide"),
    },
    {
      id: "briefing",
      label: t("nbToolBriefing"),
      icon: <FileText className="h-3.5 w-3.5" />,
      disabled: !hasDocs || !onGenerateStudioKind || Boolean(generatingKind),
      loading: generatingKind === "briefing",
      onClick: () => onGenerateStudioKind?.("briefing"),
    },
    {
      id: "faq",
      label: t("nbToolFaq"),
      icon: <HelpCircle className="h-3.5 w-3.5" />,
      disabled: !hasDocs || !onGenerateStudioKind || Boolean(generatingKind),
      loading: generatingKind === "faq",
      onClick: () => onGenerateStudioKind?.("faq"),
    },
    {
      id: "comparison",
      label: t("nbToolComparison"),
      icon: <FileSpreadsheet className="h-3.5 w-3.5" />,
      disabled: !hasDocs || !onGenerateStudioKind || Boolean(generatingKind),
      loading: generatingKind === "comparison",
      onClick: () => onGenerateStudioKind?.("comparison"),
    },
    {
      id: "mindmap",
      label: t("nbToolMindmap"),
      icon: <Network className="h-3.5 w-3.5" />,
      disabled: !hasDocs || !onGenerateStudioKind || Boolean(generatingKind),
      loading: generatingKind === "mindmap",
      onClick: () => onGenerateStudioKind?.("mindmap"),
    },
    {
      id: "audio",
      label: t("nbToolAudio"),
      icon: <Headphones className="h-3.5 w-3.5" />,
      disabled: !hasDocs || !onOpenAudioModal || Boolean(generatingKind),
      loading: generatingKind === "audio",
      onClick: () => onOpenAudioModal?.(),
    },
    {
      id: "flashcards",
      label: t("nbToolFlashcards"),
      icon: <Layers className="h-3.5 w-3.5" />,
      disabled: !hasDocs || !onOpenFlashcardsModal,
      onClick: () => onOpenFlashcardsModal?.(),
    },
    {
      id: "exam",
      label: t("nbToolExam"),
      icon: <ClipboardCheck className="h-3.5 w-3.5" />,
      onClick: () => onOpenFocus({ type: "exam" }),
    },
  ];

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header */}
      <div
        className="flex items-center justify-between border-b px-3.5 py-3"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-1.5 text-xs font-bold">
          <Sparkles className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>{t("nbStudio")}</span>
        </div>
        <button
          type="button"
          onClick={() => void onCreateBlankNote()}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t("nbToolNote")}</span>
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {/* Mastery Mini Banner */}
        <button
          type="button"
          onClick={() => onOpenFocus({ type: "mastery" })}
          className="w-full rounded-xl border p-3 text-left transition-colors cursor-pointer hover:opacity-90"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold flex items-center gap-1.5">
              <Target className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
              <span>{t("nbToolMastery")}</span>
            </span>
            <span
              className="text-xs font-bold"
              style={{ color: "var(--accent)" }}
            >
              {course.mastery.overallScore !== null
                ? `${course.mastery.overallScore}%`
                : "—"}
            </span>
          </div>
          <div
            className="mt-1.5 flex items-center justify-between text-[11px]"
            style={{ color: "var(--text-muted)" }}
          >
            <span>
              {course.mastery.dueFlashcardsCount} {t("dueCount")}
            </span>
            <span
              style={{
                color:
                  course.mastery.weakSpotCount > 0
                    ? "#d97706"
                    : "var(--text-muted)",
              }}
            >
              {course.mastery.weakSpotCount}{" "}
              {locale === "vi" ? "lỗ hổng" : "weak spots"}
            </span>
          </div>
        </button>

        {/* Studio Generators Grid */}
        <div className="space-y-2">
          <div
            className="text-[11px] font-semibold uppercase tracking-wide"
            style={{ color: "var(--text-muted)" }}
          >
            {t("nbStudioToolsTitle")}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {generatorButtons.map((btn) => (
              <button
                key={btn.id}
                type="button"
                disabled={btn.disabled}
                onClick={btn.onClick}
                className="flex items-center gap-2 rounded-xl border px-2.5 py-2.5 text-left text-xs font-medium cursor-pointer transition-opacity hover:opacity-85 disabled:opacity-45 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <span style={{ color: "var(--accent)" }}>
                  {btn.loading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    btn.icon
                  )}
                </span>
                <span className="truncate">{btn.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Saved Artifacts & Notes List */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span
              className="text-[11px] font-semibold uppercase tracking-wide"
              style={{ color: "var(--text-muted)" }}
            >
              {t("nbStudioSavedTitle")} ({items.length})
            </span>
          </div>

          {loadingItems ? (
            <div className="py-8 flex justify-center">
              <Loader2 className="h-4 w-4 animate-spin" />
            </div>
          ) : items.length === 0 ? (
            <div
              className="rounded-xl border border-dashed p-4 text-center text-[11px] leading-relaxed"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              {t("nbStudioEmpty")}
            </div>
          ) : (
            <div className="space-y-1.5">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeView({ type: "item", itemId: item.id })}
                  className="flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors cursor-pointer hover:opacity-90"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <span
                    className="mt-0.5 rounded-lg p-1.5"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    {kindIcon(item.kind)}
                  </span>
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1">
                      {item.isPinned && (
                        <Pin
                          className="h-3 w-3 shrink-0"
                          style={{ color: "var(--accent)" }}
                        />
                      )}
                      <span className="text-xs font-semibold truncate">
                        {item.title}
                      </span>
                    </div>
                    <div
                      className="flex items-center gap-2 text-[10px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span className="uppercase">{item.kind.replace("_", " ")}</span>
                      <span>·</span>
                      <span>
                        {new Date(item.updatedAt).toLocaleDateString(locale)}
                      </span>
                      {item.convertedDocumentId && (
                        <span style={{ color: "var(--accent)" }}>
                          • Source
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
