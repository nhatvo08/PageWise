"use client";

import { CardLimitSummary } from "@/components/shared/CardLimitSummary";

import {CourseStudyPlanPanel} from "./CourseStudyPlanPanel";
import {CourseKnowledgeGraphPanel} from "./CourseKnowledgeGraphPanel";
import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  ClipboardCheck,
  Layers,
  MessageSquare,
  Target,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CourseDetail, CourseWeakSpotItem } from "../schemas";

interface CourseMasteryPanelProps {
  course: CourseDetail;
  inspect?:React.ComponentProps<typeof CourseKnowledgeGraphPanel>["open"];
  ask?:React.ComponentProps<typeof CourseKnowledgeGraphPanel>["ask"];
  exam?:React.ComponentProps<typeof CourseStudyPlanPanel>["exam"];
  onAskWeakSpot?: (weakSpot: CourseWeakSpotItem) => void;
  onDrillWeakSpotExam?: (weakSpot: CourseWeakSpotItem) => void;
}

export function CourseMasteryPanel({
  course,
  inspect,
  ask,
  exam,
  onAskWeakSpot,
  onDrillWeakSpotExam,
}: CourseMasteryPanelProps) {
  const { locale, t } = useApp();
  const { mastery } = course;
  const [tab, select] = React.useState(0);
  function open(id: string, n: number) {
    const d = course.documents.find((doc) => doc.id === id);
    if (d) {
      inspect?.({
        documentId: id,
        documentTitle: d.title,
        unitIndex: n,
        unitLabel: "#" + n,
        heading: "",
        snippet: "",
      });
    }
  }
  const tabs = inspect && (
    <nav className="mb-3 flex flex-wrap gap-2">
      {[t("nbRadar2"), t("nbPlan2"), t("nbGraph2")].map((label, i) => (
        <button
          key={i}
          className={
            "rounded-lg px-3 py-2 text-sm " +
            (i === tab ? "bg-[var(--accent)] text-white" : "bg-[var(--bg-secondary)]")
          }
          onClick={() => select(i)}
        >
          {label}
        </button>
      ))}
    </nav>
  );
  if (tab === 1 && exam) return <>{tabs}<CourseStudyPlanPanel {...{ course, open, exam }} /></>;
  if (tab === 2 && inspect && ask) return <>{tabs}<CourseKnowledgeGraphPanel course={course} open={inspect} ask={ask} /></>;

  return (
    <div className="space-y-4">
      {tabs}
      <MasteryMetricsGrid mastery={mastery} locale={locale} />
      <MasteryWeakSpotsSection
        weakSpots={mastery.weakSpots}
        locale={locale}
        t={t}
        hasInspect={Boolean(inspect)}
        onOpen={open}
        onAskWeakSpot={onAskWeakSpot}
        onDrillWeakSpotExam={onDrillWeakSpotExam}
      />
      <MasteryDocumentsBreakdown
        documents={course.documents}
        locale={locale}
        hasInspect={Boolean(inspect)}
        onOpen={open}
      />
    </div>
  );
}

function MasteryMetricsGrid({
  mastery,
  locale,
}: {
  mastery: CourseDetail["mastery"];
  locale: "vi" | "en";
}) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      <div
        className="rounded-2xl border p-4 space-y-1"
        style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
      >
        <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {locale === "vi" ? "Độ thành thạo môn" : "Course Mastery"}
        </span>
        <div className="text-2xl font-bold" style={{ color: "var(--accent)" }}>
          {mastery.overallScore !== null ? `${mastery.overallScore}%` : "—"}
        </div>
      </div>

      <div
        className="rounded-2xl border p-4 space-y-1"
        style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
      >
        <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {locale === "vi" ? "Tiến độ đọc TB" : "Avg Reading"}
        </span>
        <div className="text-2xl font-bold">{mastery.avgReadingProgress}%</div>
      </div>

      <div
        className="rounded-2xl border p-4 space-y-1"
        style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
      >
        <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {locale === "vi" ? "Flashcards đến hạn" : "Due Flashcards"}
        </span>
        <div className="flex items-baseline justify-between">
          <span className="text-2xl font-bold">
            {mastery.dueFlashcardsCount}
            <CardLimitSummary limits={mastery.cardLimits} />
          </span>
          <Link
            href="/flashcards/review"
            className="text-[11px] font-semibold underline"
            style={{ color: "var(--accent)" }}
          >
            {locale === "vi" ? "Ôn ngay" : "Review"}
          </Link>
        </div>
      </div>

      <div
        className="rounded-2xl border p-4 space-y-1"
        style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
      >
        <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {locale === "vi" ? "Lỗ hổng phát hiện" : "Weak Spots"}
        </span>
        <div
          className="text-2xl font-bold"
          style={{ color: mastery.weakSpotCount > 0 ? "#d97706" : "var(--text-primary)" }}
        >
          {mastery.weakSpotCount}
        </div>
      </div>
    </div>
  );
}

function MasteryWeakSpotsSection({
  weakSpots,
  locale,
  t,
  hasInspect,
  onOpen,
  onAskWeakSpot,
  onDrillWeakSpotExam,
}: {
  weakSpots: CourseWeakSpotItem[];
  locale: "vi" | "en";
  t: ReturnType<typeof useApp>["t"];
  hasInspect: boolean;
  onOpen: (id: string, unitIndex: number) => void;
  onAskWeakSpot?: (weakSpot: CourseWeakSpotItem) => void;
  onDrillWeakSpotExam?: (weakSpot: CourseWeakSpotItem) => void;
}) {
  return (
    <div
      className="rounded-2xl border p-4 space-y-3"
      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
    >
      <div className="flex items-center gap-2 text-sm font-bold">
        <Target className="h-4 w-4" style={{ color: "#d97706" }} />
        <span>
          {locale === "vi"
            ? "Lỗ hổng kiến thức cần ưu tiên trên toàn môn học"
            : "Priority Weak Spots Across Course Readings"}
        </span>
      </div>

      {weakSpots.length === 0 ? (
        <p className="text-xs py-4" style={{ color: "var(--text-secondary)" }}>
          {locale === "vi"
            ? "Chưa có lỗ hổng nào được ghi nhận. Hãy làm Quiz hoặc ôn Flashcards trong các tài liệu để Study Coach theo dõi độ thành thạo."
            : "No weak spots detected yet. Take quizzes or review flashcards inside course readings so Study Coach can map mastery."}
        </p>
      ) : (
        <div className="space-y-2">
          {weakSpots.map((ws, i) => (
            <div
              key={`${ws.documentId}-${ws.unitIndex}-${i}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            >
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" style={{ color: "#d97706" }} />
                  <span className="truncate">
                    {ws.documentTitle} · {ws.unitLabel}
                  </span>
                  {ws.masteryScore !== null && (
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                      style={{ backgroundColor: "rgba(217, 119, 6, 0.14)", color: "#b45309" }}
                    >
                      {ws.masteryScore}%
                    </span>
                  )}
                </div>
                {ws.missedTopics.length > 0 && (
                  <p className="text-[11px] truncate" style={{ color: "var(--text-secondary)" }}>
                    {ws.missedTopics.slice(0, 2).join(" · ")}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {onAskWeakSpot && (
                  <button
                    type="button"
                    onClick={() => onAskWeakSpot(ws)}
                    className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold cursor-pointer hover:opacity-85"
                    style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
                  >
                    <MessageSquare className="h-3 w-3" />
                    <span>{t("nbWeakSpotAsk")}</span>
                  </button>
                )}
                {onDrillWeakSpotExam && (
                  <button
                    type="button"
                    onClick={() => onDrillWeakSpotExam(ws)}
                    className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold cursor-pointer hover:opacity-85"
                    style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
                  >
                    <ClipboardCheck className="h-3 w-3" />
                    <span>{t("nbWeakSpotExam")}</span>
                  </button>
                )}
                <Link
                  onClick={(e) => {
                    if (hasInspect) {
                      e.preventDefault();
                      onOpen(ws.documentId, ws.unitIndex);
                    }
                  }}
                  href={`/reader/${ws.documentId}?unit=${ws.unitIndex}&tab=coach`}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold shrink-0"
                  style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                >
                  <span>{locale === "vi" ? "Ôn ngay" : "Study"}</span>
                  <ArrowUpRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function MasteryDocumentsBreakdown({
  documents,
  locale,
  hasInspect,
  onOpen,
}: {
  documents: CourseDetail["documents"];
  locale: "vi" | "en";
  hasInspect: boolean;
  onOpen: (id: string, currentUnit: number) => void;
}) {
  return (
    <div
      className="rounded-2xl border p-4 space-y-2.5"
      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
    >
      <h3 className="text-sm font-bold flex items-center gap-2">
        <BookOpen className="h-4 w-4" style={{ color: "var(--accent)" }} />
        <span>
          {locale === "vi" ? "Chi tiết từng tài liệu" : "Per-Document Breakdown"}
        </span>
      </h3>
      <div className="space-y-2">
        {documents.map((doc) => (
          <div
            key={doc.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
          >
            <Link
              onClick={(e) => {
                if (hasInspect) {
                  e.preventDefault();
                  onOpen(doc.id, doc.currentUnit);
                }
              }}
              href={`/reader/${doc.id}`}
              className="font-semibold hover:underline truncate flex-1 min-w-[160px]"
              style={{ color: "var(--accent)" }}
            >
              {doc.title}
            </Link>
            <div className="flex items-center gap-3 text-[11px]" style={{ color: "var(--text-secondary)" }}>
              <span>
                {locale === "vi" ? "Đọc:" : "Read:"} {doc.readingProgress}%
              </span>
              <span className="inline-flex items-center gap-1">
                <Layers className="h-3 w-3" />
                {doc.dueFlashcardsCount}/{doc.totalFlashcardsCount}
              </span>
              <span>
                {locale === "vi" ? "Mastery:" : "Mastery:"}{" "}
                {doc.masteryScore !== null ? `${doc.masteryScore}%` : "—"}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
