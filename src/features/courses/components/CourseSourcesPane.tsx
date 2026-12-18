"use client";

import React from "react";
import {
  BookOpen,
  FileCode2,
  FileText,
  Plus,
  Presentation,
  Sparkles,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CourseDetail } from "../schemas";
import {
  SourceGuideViewer,
  type SourceInspectionTarget,
} from "./SourceGuideViewer";

interface CourseSourcesPaneProps {
  course: CourseDetail;
  selectedDocIds: string[];
  onToggleDoc: (docId: string) => void;
  onToggleAll: () => void;
  onOpenAddModal: () => void;
  inspectTarget: SourceInspectionTarget | null;
  onInspectSource: (target: SourceInspectionTarget | null) => void;
  onAskQuestion: (question: string) => void;
}

function DocIcon({ fileType }: { fileType: string }) {
  const cls = "h-3.5 w-3.5 shrink-0";
  if (fileType === "pptx") return <Presentation className={cls} />;
  if (fileType === "md" || fileType === "html") return <FileCode2 className={cls} />;
  return <FileText className={cls} />;
}

export function CourseSourcesPane({
  course,
  selectedDocIds,
  onToggleDoc,
  onToggleAll,
  onOpenAddModal,
  inspectTarget,
  onInspectSource,
  onAskQuestion,
}: CourseSourcesPaneProps) {
  const { t } = useApp();

  if (inspectTarget) {
    return (
      <SourceGuideViewer
        courseId={course.id}
        target={inspectTarget}
        onBack={() => onInspectSource(null)}
        onAskQuestion={onAskQuestion}
      />
    );
  }

  const allSelected =
    course.documents.length > 0 &&
    selectedDocIds.length === course.documents.length;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Pane Header */}
      <div
        className="flex items-center justify-between gap-2 border-b px-3.5 py-3"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-1.5 text-xs font-bold">
          <BookOpen className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>{t("nbSources")}</span>
          <span
            className="rounded-full px-1.5 py-0.5 text-[10px]"
            style={{
              backgroundColor: "var(--bg-secondary)",
              color: "var(--text-muted)",
            }}
          >
            {course.documents.length}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenAddModal}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer hover:opacity-90"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t("nbAddSources")}</span>
        </button>
      </div>

      {/* Select All Row */}
      {course.documents.length > 0 && (
        <label
          className="flex items-center justify-between border-b px-3.5 py-2 text-[11px] cursor-pointer select-none"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={onToggleAll}
              className="cursor-pointer"
            />
            <span>{t("nbSelectAllSources")}</span>
          </span>
          <span>
            {selectedDocIds.length}/{course.documents.length}
          </span>
        </label>
      )}

      {/* Source List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {course.documents.length === 0 ? (
          <div className="py-10 px-3 text-center space-y-3">
            <BookOpen
              className="mx-auto h-8 w-8"
              style={{ color: "var(--text-muted)" }}
            />
            <div className="space-y-1">
              <p className="text-xs font-semibold">{t("nbNoSourcesTitle")}</p>
              <p
                className="text-[11px] leading-relaxed"
                style={{ color: "var(--text-muted)" }}
              >
                {t("nbNoSourcesDesc")}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAddModal}
              className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t("nbAddSources")}</span>
            </button>
          </div>
        ) : (
          course.documents.map((doc) => {
            const checked = selectedDocIds.includes(doc.id);
            return (
              <div
                key={doc.id}
                className="group rounded-xl border p-2.5 transition-colors"
                style={{
                  backgroundColor: checked
                    ? "var(--bg-primary)"
                    : "var(--bg-secondary)",
                  borderColor: checked
                    ? "var(--border-strong)"
                    : "var(--border-subtle)",
                  opacity: checked ? 1 : 0.6,
                }}
              >
                <div className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleDoc(doc.id)}
                    className="mt-1 cursor-pointer shrink-0"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onInspectSource({
                        documentId: doc.id,
                        unitIndex: Math.max(1, doc.currentUnit || 1),
                      })
                    }
                    className="flex-1 min-w-0 text-left space-y-1.5 cursor-pointer"
                  >
                    <div className="flex items-start gap-1.5">
                      <span
                        className="mt-0.5"
                        style={{ color: "var(--accent)" }}
                      >
                        <DocIcon fileType={doc.fileType} />
                      </span>
                      <span className="text-xs font-semibold leading-snug line-clamp-2 group-hover:underline">
                        {doc.title}
                      </span>
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-1.5 text-[10px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span
                        className="rounded px-1.5 py-0.5 uppercase font-semibold"
                        style={{ backgroundColor: "var(--bg-secondary)" }}
                      >
                        {doc.role}
                      </span>
                      <span>{doc.readingProgress}%</span>
                      {doc.masteryScore !== null && (
                        <span style={{ color: "var(--accent)" }}>
                          {doc.masteryScore}%
                        </span>
                      )}
                      {doc.hasGuide && (
                        <span
                          className="inline-flex items-center gap-0.5"
                          style={{ color: "var(--accent)" }}
                          title="Source Guide ready"
                        >
                          <Sparkles className="h-2.5 w-2.5" />
                          Guide
                        </span>
                      )}
                    </div>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
