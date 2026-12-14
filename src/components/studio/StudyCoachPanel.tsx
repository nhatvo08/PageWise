"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Target,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Database,
  ClipboardCheck,
  Layers,
  MessageSquare,
  MapPin,
  Brain,
  Sparkles,
  AlertCircle,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type {
  DocumentMasteryReport,
  UnitMasteryItem,
} from "@/lib/learning/mastery";

interface StudyCoachPanelProps {
  documentId: string;
  onNavigate: (unitIndex: number) => void;
  onLaunchRemedialQuiz: (unitIndex?: number) => void;
  onStartFlashcardReview: () => void;
  onAskTutor: (prompt: string, unitIndex: number) => void;
  onWeakSpotCountChange?: (count: number) => void;
}

export function StudyCoachPanel({
  documentId,
  onNavigate,
  onLaunchRemedialQuiz,
  onStartFlashcardReview,
  onAskTutor,
  onWeakSpotCountChange,
}: StudyCoachPanelProps) {
  const { locale } = useApp();
  const [report, setReport] = useState<DocumentMasteryReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [reindexing, setReindexing] = useState(false);
  const [reindexMsg, setReindexMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const loadMastery = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/learning/mastery?documentId=${documentId}`);
      if (res.ok) {
        const data = await res.json();
        setReport(data.mastery || null);
        onWeakSpotCountChange?.(data.mastery?.weakSpotCount || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [documentId, onWeakSpotCountChange]);

  useEffect(() => {
    loadMastery();
  }, [loadMastery]);

  const handleReindexEmbeddings = async (missingOnly = false) => {
    setReindexing(true);
    setReindexMsg(null);
    try {
      const res = await fetch(`/api/documents/${documentId}/embeddings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ missingOnly }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Embedding re-index failed");
      }
      setReindexMsg({
        ok: true,
        text:
          locale === "vi"
            ? `Đã nhúng Vector thành công: ${data.embeddedChunks}/${data.totalChunks} chunks (${data.embeddingModel}).`
            : `Vector indexing complete: ${data.embeddedChunks}/${data.totalChunks} chunks (${data.embeddingModel}).`,
      });
      await loadMastery();
    } catch (err) {
      setReindexMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Re-index failed",
      });
    } finally {
      setReindexing(false);
    }
  };

  const describeWeakReasons = (u: UnitMasteryItem): string => {
    const parts: string[] = [];
    if (u.quizTotal > 0 && u.quizCorrect < u.quizTotal) {
      const missed = Math.max(1, Math.round(u.quizTotal - u.quizCorrect));
      parts.push(
        locale === "vi"
          ? `Quiz sai ~${missed}/${u.quizTotal} câu`
          : `Missed ~${missed}/${u.quizTotal} quiz Qs`
      );
    }
    if (u.flashcardsLapses > 0) {
      parts.push(
        locale === "vi"
          ? `${u.flashcardsLapses} lần quên Flashcard`
          : `${u.flashcardsLapses} flashcard lapses`
      );
    }
    if (u.latestFeynmanScore !== null && u.latestFeynmanScore < 70) {
      parts.push(`Feynman ${u.latestFeynmanScore}/100`);
    }
    return parts.join(" · ");
  };

  const embedPct =
    report && report.embeddings.totalChunks > 0
      ? Math.round(
          (report.embeddings.embeddedChunks / report.embeddings.totalChunks) *
            100
        )
      : 0;

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div
        className="flex items-center justify-between gap-2 border-b px-3.5 py-2.5 shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <Target className="h-4 w-4" style={{ color: "var(--accent)" }} />
          <span>
            {locale === "vi"
              ? "Study Coach & Độ nắm vững"
              : "Study Coach & Mastery"}
          </span>
        </div>
        <button
          type="button"
          onClick={loadMastery}
          disabled={loading}
          className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
          title="Refresh"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {loading && !report ? (
          <div className="py-12 flex justify-center">
            <Loader2
              className="h-5 w-5 animate-spin"
              style={{ color: "var(--accent)" }}
            />
          </div>
        ) : !report ? null : (
          <>
            {/* Summary KPI Cards */}
            <div className="grid grid-cols-3 gap-2">
              <div
                className="rounded-xl border p-2.5 text-center"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div
                  className="text-lg font-bold"
                  style={{ color: "var(--accent)" }}
                >
                  {report.overallScore !== null ? `${report.overallScore}%` : "—"}
                </div>
                <div
                  className="text-[10px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  {locale === "vi" ? "Độ nắm vững" : "Mastery"}
                </div>
              </div>

              <div
                className="rounded-xl border p-2.5 text-center"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor:
                    report.weakSpotCount > 0
                      ? "var(--danger)"
                      : "var(--border-subtle)",
                }}
              >
                <div
                  className="text-lg font-bold"
                  style={{
                    color:
                      report.weakSpotCount > 0
                        ? "var(--danger)"
                        : "var(--text-primary)",
                  }}
                >
                  {report.weakSpotCount}
                </div>
                <div
                  className="text-[10px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  {locale === "vi" ? "Lỗ hổng" : "Weak spots"}
                </div>
              </div>

              <div
                className="rounded-xl border p-2.5 text-center"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="text-lg font-bold">
                  {report.dueFlashcardsCount}
                </div>
                <div
                  className="text-[10px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  {locale === "vi" ? "Thẻ đến hạn" : "Due cards"}
                </div>
              </div>
            </div>

            {/* Quick Action Bar */}
            {(report.weakSpotCount > 0 || report.dueFlashcardsCount > 0) && (
              <div className="flex flex-wrap gap-1.5">
                {report.weakSpotCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onLaunchRemedialQuiz()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer hover:opacity-90"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-foreground)",
                    }}
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    <span>
                      {locale === "vi"
                        ? "Tạo Quiz vá tất cả lỗ hổng"
                        : "Generate Remedial Quiz"}
                    </span>
                  </button>
                )}
                {report.dueFlashcardsCount > 0 && (
                  <button
                    type="button"
                    onClick={onStartFlashcardReview}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer hover:opacity-85"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--accent)",
                      color: "var(--accent)",
                    }}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>
                      {locale === "vi"
                        ? `Ôn ${report.dueFlashcardsCount} thẻ`
                        : `Review ${report.dueFlashcardsCount}`}
                    </span>
                  </button>
                )}
              </div>
            )}

            {/* Priority Weak Spots */}
            <section className="space-y-2">
              <h3 className="text-xs font-semibold flex items-center gap-1.5">
                <AlertTriangle
                  className="h-3.5 w-3.5"
                  style={{
                    color:
                      report.weakSpots.length > 0
                        ? "var(--danger)"
                        : "var(--text-muted)",
                  }}
                />
                <span>
                  {locale === "vi"
                    ? "Lỗ hổng kiến thức ưu tiên"
                    : "Priority Knowledge Gaps"}
                </span>
              </h3>

              {report.weakSpots.length === 0 ? (
                <div
                  className="rounded-xl border p-3.5 text-xs flex items-start gap-2.5"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 mt-0.5"
                    style={{ color: "var(--accent)" }}
                  />
                  <div>
                    {report.totalQuizAttempts === 0 &&
                    report.totalFeynmanChecks === 0 ? (
                      <span>
                        {locale === "vi"
                          ? "Chưa có dữ liệu kiểm tra. Hãy làm 1 bài Quiz hoặc dùng Feynman Check trong Ghi chú để Study Coach phát hiện điểm yếu của bạn."
                          : "No assessment data yet. Take a Quiz or run a Feynman Check on your notes so Study Coach can diagnose weak spots."}
                      </span>
                    ) : (
                      <span>
                        {locale === "vi"
                          ? "Xuất sắc! Hiện không phát hiện lỗ hổng kiến thức nghiêm trọng nào trong tài liệu này."
                          : "Great job! No critical knowledge gaps detected in this document right now."}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {report.weakSpots.map((u) => (
                    <div
                      key={u.unitIndex}
                      className="rounded-xl border p-3 space-y-2"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--danger)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onNavigate(u.unitIndex)}
                          className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer hover:underline"
                          style={{ color: "var(--accent)" }}
                        >
                          <MapPin className="h-3 w-3" />
                          <span>{u.unitLabel}</span>
                        </button>
                        {u.masteryScore !== null && (
                          <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                            style={{
                              backgroundColor: "var(--danger-soft)",
                              color: "var(--danger)",
                            }}
                          >
                            {u.masteryScore}%
                          </span>
                        )}
                      </div>

                      <p
                        className="text-[11px]"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {describeWeakReasons(u)}
                      </p>

                      {u.missedTopics.length > 0 && (
                        <ul
                          className="text-[11px] space-y-0.5 pl-3 list-disc"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {u.missedTopics.slice(0, 2).map((topic, idx) => (
                            <li key={idx} className="line-clamp-1">
                              {topic}
                            </li>
                          ))}
                        </ul>
                      )}

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => onLaunchRemedialQuiz(u.unitIndex)}
                          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <ClipboardCheck className="h-3 w-3" />
                          <span>
                            {locale === "vi" ? "Quiz mục này" : "Quiz this unit"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const topics = u.missedTopics.join("; ");
                            const prompt =
                              locale === "vi"
                                ? `Study Coach phát hiện mình đang yếu ở ${u.unitLabel} (${describeWeakReasons(u)})${topics ? `. Các phần hay nhầm: ${topics}` : ""}. Hãy giảng lại ngắn gọn bản chất cốt lõi của mục này và đặt 1 câu hỏi kiểm tra nhanh giúp mình vá lỗ hổng.`
                                : `Study Coach flagged ${u.unitLabel} as a weak spot (${describeWeakReasons(u)})${topics ? `. Struggling areas: ${topics}` : ""}. Re-explain the core principles clearly and give me 1 quick check question.`;
                            onAskTutor(prompt, u.unitIndex);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer"
                          style={{
                            backgroundColor: "var(--accent)",
                            color: "var(--accent-foreground)",
                          }}
                        >
                          <MessageSquare className="h-3 w-3" />
                          <span>
                            {locale === "vi" ? "Hỏi Gia sư AI" : "Ask AI Tutor"}
                          </span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Unit Mastery Map */}
            {report.units.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-xs font-semibold flex items-center gap-1.5">
                  <Brain className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                  <span>
                    {locale === "vi"
                      ? "Bản đồ nắm vững theo từng mục"
                      : "Unit Mastery Map"}
                  </span>
                </h3>
                <div className="space-y-1.5">
                  {report.units.map((u) => {
                    const barColor =
                      u.status === "strong"
                        ? "#16a34a"
                        : u.status === "developing"
                          ? "#d97706"
                          : u.status === "weak"
                            ? "#dc2626"
                            : "var(--border-strong)";
                    return (
                      <button
                        key={u.unitIndex}
                        type="button"
                        onClick={() => onNavigate(u.unitIndex)}
                        className="w-full text-left rounded-xl border p-2.5 space-y-1.5 cursor-pointer hover:opacity-90 transition-opacity"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold truncate">
                            {u.unitLabel}
                          </span>
                          <span
                            className="font-mono text-[11px] font-bold shrink-0"
                            style={{ color: barColor }}
                          >
                            {u.masteryScore !== null
                              ? `${u.masteryScore}%`
                              : locale === "vi"
                                ? "Chưa kiểm tra"
                                : "Untested"}
                          </span>
                        </div>
                        <div
                          className="h-1.5 w-full rounded-full overflow-hidden"
                          style={{ backgroundColor: "var(--bg-secondary)" }}
                        >
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${u.masteryScore ?? 8}%`,
                              backgroundColor: barColor,
                            }}
                          />
                        </div>
                        <div
                          className="flex flex-wrap gap-2 text-[10px]"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {u.quizTotal > 0 && (
                            <span>
                              Quiz: {Math.round(u.quizCorrect * 10) / 10}/
                              {u.quizTotal}
                            </span>
                          )}
                          {u.flashcardsTotal > 0 && (
                            <span>
                              Cards: {u.flashcardsTotal}
                              {u.flashcardsLapses > 0
                                ? ` (${u.flashcardsLapses} lapses)`
                                : ""}
                            </span>
                          )}
                          {u.latestFeynmanScore !== null && (
                            <span>Feynman: {u.latestFeynmanScore}/100</span>
                          )}
                          {u.notesCount > 0 && <span>Notes: {u.notesCount}</span>}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Vector RAG & Embedding Index Status */}
            <section
              className="rounded-xl border p-3.5 space-y-2.5"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Database
                    className="h-3.5 w-3.5"
                    style={{ color: "var(--accent)" }}
                  />
                  <span>Vector RAG Embedding</span>
                </div>
                <span
                  className="text-[11px] font-mono font-semibold"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {report.embeddings.embeddedChunks}/
                  {report.embeddings.totalChunks} ({embedPct}%)
                </span>
              </div>

              <div
                className="h-1.5 w-full rounded-full overflow-hidden"
                style={{ backgroundColor: "var(--bg-secondary)" }}
              >
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${embedPct}%`,
                    backgroundColor: "var(--accent)",
                  }}
                />
              </div>

              {report.embeddings.hasEmbeddingProvider ? (
                <div className="space-y-2">
                  <p
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Provider: {report.embeddings.providerName} (
                    <span className="font-mono">
                      {report.embeddings.embeddingModel}
                    </span>
                    )
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {report.embeddings.embeddedChunks <
                      report.embeddings.totalChunks && (
                      <button
                        type="button"
                        disabled={reindexing}
                        onClick={() => handleReindexEmbeddings(true)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                        style={{
                          backgroundColor: "var(--accent)",
                          color: "var(--accent-foreground)",
                        }}
                      >
                        {reindexing ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Sparkles className="h-3 w-3" />
                        )}
                        <span>
                          {locale === "vi"
                            ? "Nhúng các phần còn thiếu"
                            : "Embed Missing Chunks"}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={reindexing}
                      onClick={() => handleReindexEmbeddings(false)}
                      className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer disabled:opacity-50"
                      style={{
                        backgroundColor: "var(--bg-secondary)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      {reindexing ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3 w-3" />
                      )}
                      <span>
                        {locale === "vi"
                          ? "Đánh chỉ mục lại toàn bộ"
                          : "Re-index All"}
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-[11px] space-y-1.5" style={{ color: "var(--text-secondary)" }}>
                  <p>
                    {locale === "vi"
                      ? "Đang dùng SQLite FTS5 tìm kiếm từ khóa. Cấu hình Embedding Model trong Cài đặt để bật tìm kiếm ngữ nghĩa (Vector Hybrid RAG)."
                      : "Currently using SQLite FTS5 keyword search. Configure an Embedding Model in Settings to enable semantic Vector Hybrid RAG."}
                  </p>
                  <Link
                    href="/settings"
                    className="inline-flex items-center gap-1 font-semibold underline"
                    style={{ color: "var(--accent)" }}
                  >
                    {locale === "vi" ? "Mở Cài đặt AI →" : "Open AI Settings →"}
                  </Link>
                </div>
              )}

              {reindexMsg && (
                <div
                  className="flex items-start gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px]"
                  style={{
                    backgroundColor: reindexMsg.ok
                      ? "var(--accent-soft)"
                      : "var(--danger-soft)",
                    color: reindexMsg.ok ? "var(--accent)" : "var(--danger)",
                  }}
                >
                  {reindexMsg.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  )}
                  <span>{reindexMsg.text}</span>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
