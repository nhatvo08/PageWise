"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, CheckCircle2, FastForward, HelpCircle, Loader2, Send, Sparkles, X } from "lucide-react";
import type { AskQuestionAnswers } from "@/core";
import type { ChatAskQuestionPart } from "../types";
import { dispatchHarnessAutoResume, dispatchHarnessStatefulResume } from "../harness-events";

export interface AskQuestionCardProps {
  part: ChatAskQuestionPart;
  locale?: "vi" | "en";
}

const RECOMMENDED_PREFIX_RE = /^\(\s*(?:recommended|khuyên dùng|đề xuất)\s*\)\s*/i;

function parseOptionDisplay(raw: string, isRecommendedByIndex: boolean) {
  const hasPrefix = RECOMMENDED_PREFIX_RE.test(raw);
  return {
    label: hasPrefix ? raw.replace(RECOMMENDED_PREFIX_RE, "").trim() : raw,
    isRecommended: isRecommendedByIndex || hasPrefix,
  };
}

export const AskQuestionCard = React.memo(function AskQuestionCard({
  part,
  locale = "vi",
}: AskQuestionCardProps) {
  const isVi = locale === "vi";
  const [status, setStatus] = useState(part.status);
  const [answers, setAnswers] = useState<AskQuestionAnswers>(() => {
    if (part.answers) return part.answers;
    const init: AskQuestionAnswers = {};
    for (const q of part.prompt.questions) {
      init[q.id] =
        typeof q.recommendedIndex === "number" && q.options[q.recommendedIndex]
          ? [q.options[q.recommendedIndex]]
          : [];
    }
    return init;
  });
  const [otherDrafts, setOtherDrafts] = useState<Record<string, string>>({});
  const [busyMode, setBusyMode] = useState<"submit" | "proceed" | "skip" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rowRefs = useRef<Record<string, Array<HTMLElement | null>>>({});

  useEffect(() => {
    if (part.status !== status && part.status !== "pending") {
      setStatus(part.status);
      if (part.answers) setAnswers(part.answers);
    }
  }, [part.answers, part.status, status]);

  const busy = busyMode !== null;

  const toggleOption = (qId: string, option: string, multi: boolean) => {
    if (status !== "pending" || busy) return;
    setAnswers((prev) => {
      const cur = prev[qId] ?? [];
      if (!multi) return { ...prev, [qId]: [option] };
      const exists = cur.includes(option);
      return { ...prev, [qId]: exists ? cur.filter((x) => x !== option) : [...cur, option] };
    });
    if (!multi) {
      setOtherDrafts((prev) => (prev[qId] ? { ...prev, [qId]: "" } : prev));
    }
  };

  const handleOtherChange = (qId: string, value: string, multi: boolean) => {
    setOtherDrafts((prev) => ({ ...prev, [qId]: value }));
    if (!multi && value.trim()) {
      setAnswers((prev) => (prev[qId]?.length ? { ...prev, [qId]: [] } : prev));
    }
  };

  const buildPayloadAnswers = (): AskQuestionAnswers => {
    const out: AskQuestionAnswers = {};
    for (const q of part.prompt.questions) {
      const other = (otherDrafts[q.id] ?? "").trim();
      if (!q.multiSelect && other) {
        out[q.id] = [other];
      } else {
        const picked = [...(answers[q.id] ?? [])];
        if (other) picked.push(other);
        out[q.id] = picked;
      }
    }
    return out;
  };

  const hasAnySelection = part.prompt.questions.some(
    (q) => (answers[q.id]?.length ?? 0) > 0 || Boolean((otherDrafts[q.id] ?? "").trim())
  );

  const submit = async (mode: "submit" | "proceed" | "skip") => {
    if (busy || status !== "pending") return;
    const dismissed = mode === "skip";
    const proceedNow = mode === "proceed";
    setBusyMode(mode);
    setError(null);
    const finalAnswers = dismissed ? {} : buildPayloadAnswers();
    const endpoint = `/api/chat/runs/${encodeURIComponent(part.runId)}/answer`;
    const body = {
      kind: "question" as const,
      questionId: part.id,
      answers: finalAnswers,
      dismissed,
      proceedNow,
      streamContinuation: !dismissed,
    };

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const contentType = res.headers.get("content-type") ?? "";
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData?.error || `HTTP ${res.status}`);
      }
      const nextStatus: "answered" | "dismissed" = dismissed ? "dismissed" : "answered";
      setAnswers(finalAnswers);
      setStatus(nextStatus);
      if (dismissed) return;

      if (!contentType.includes("application/json")) {
        dispatchHarnessStatefulResume({
          runId: part.runId,
          sessionId: res.headers.get("X-Pagewise-Session-Id"),
          assistantMessageId: res.headers.get("X-Pagewise-Assistant-Id") || undefined,
          endpoint,
          body,
          response: res,
          answeredQuestion: { partId: part.id, runId: part.runId, status: nextStatus, answers: finalAnswers },
        });
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        checkpoint?: { sessionId?: string };
        autoResumePrompt?: string;
      };
      if (data.autoResumePrompt) {
        dispatchHarnessAutoResume({
          runId: part.runId,
          sessionId: data.checkpoint?.sessionId ?? null,
          prompt: data.autoResumePrompt,
        });
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isVi
            ? "Không gửi được câu trả lời."
            : "Failed to submit answer."
      );
    } finally {
      setBusyMode(null);
    }
  };

  const handleOptionRowKeyDown = (
    e: React.KeyboardEvent<HTMLElement>,
    q: ChatAskQuestionPart["prompt"]["questions"][number],
    rowIdx: number,
    isOtherInput: boolean
  ) => {
    if (e.nativeEvent.isComposing || busy) return;
    const totalRows = q.options.length + (q.allowOther !== false ? 1 : 0);
    if (totalRows <= 0) return;

    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const delta = e.key === "ArrowDown" ? 1 : -1;
      const nextIdx = (rowIdx + delta + totalRows) % totalRows;
      const nextEl = rowRefs.current[q.id]?.[nextIdx];
      nextEl?.focus();
      if (!q.multiSelect && nextIdx < q.options.length) {
        toggleOption(q.id, q.options[nextIdx], false);
      }
      return;
    }

    if (e.key === "Enter" && !e.shiftKey) {
      if (isOtherInput) {
        e.preventDefault();
        if (hasAnySelection) void submit("submit");
      } else if (!q.multiSelect) {
        e.preventDefault();
        const opt = q.options[rowIdx];
        if (opt && !(answers[q.id] ?? []).includes(opt)) {
          toggleOption(q.id, opt, false);
        }
        if (part.prompt.questions.length === 1 || hasAnySelection) {
          void submit("submit");
        }
      }
    }
  };

  if (status !== "pending") {
    return (
      <div
        className="my-2 rounded-2xl border px-3.5 py-2.5 text-xs not-prose space-y-2"
        style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-medium" style={{ color: "var(--text-secondary)" }}>
            <CheckCircle2
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: status === "answered" ? "#10b981" : "var(--text-muted)" }}
            />
            <span>{part.prompt.title || (isVi ? "Câu hỏi làm rõ" : "Clarification question")}</span>
          </div>
          <span
            className="rounded-full px-2 py-0.5 text-[10px] font-medium"
            style={{
              backgroundColor: status === "answered" ? "rgba(16,185,129,0.14)" : "var(--bg-elevated)",
              color: status === "answered" ? "#10b981" : "var(--text-muted)",
            }}
          >
            {status === "answered" ? (isVi ? "Đã trả lời" : "Answered") : isVi ? "Đã bỏ qua" : "Skipped"}
          </span>
        </div>
        {status === "answered" && (
          <div className="space-y-1.5">
            {part.prompt.questions.map((q) => {
              const picked = answers[q.id] ?? [];
              return (
                <div key={q.id} className="text-[11.5px] leading-snug">
                  <div style={{ color: "var(--text-muted)" }}>{q.question}</div>
                  <div className="mt-0.5 font-medium" style={{ color: "var(--text-primary)" }}>
                    {picked.length > 0
                      ? picked.map((item) => parseOptionDisplay(item, false).label).join(" · ")
                      : isVi
                        ? "(Tiến hành với mặc định)"
                        : "(Proceed with defaults)"}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className="my-2.5 rounded-2xl border p-4 text-xs not-prose space-y-3.5 shadow-xs"
      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--accent)" }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold text-[12.5px]" style={{ color: "var(--text-primary)" }}>
          <HelpCircle className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
          <span>{part.prompt.title || (isVi ? "AI cần làm rõ trước khi tiếp tục" : "Clarification needed")}</span>
        </div>
        <span
          className="rounded-full px-2 py-0.5 text-[10px] font-medium shrink-0"
          style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
        >
          {isVi ? "↑↓ chọn · Enter gửi" : "↑↓ pick · Enter send"}
        </span>
      </div>

      <div className="space-y-4">
        {part.prompt.questions.map((q, qIdx) => {
          const picked = answers[q.id] ?? [];
          const otherVal = otherDrafts[q.id] ?? "";
          const otherActive = Boolean(otherVal.trim());
          if (!rowRefs.current[q.id]) rowRefs.current[q.id] = [];

          return (
            <div key={q.id} className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <div className="font-semibold text-[13px] leading-snug" style={{ color: "var(--text-primary)" }}>
                  {part.prompt.questions.length > 1 ? `${qIdx + 1}. ` : ""}
                  {q.question}
                </div>
                {q.multiSelect && (
                  <span className="text-[10.5px] shrink-0" style={{ color: "var(--text-muted)" }}>
                    {isVi ? "Chọn nhiều" : "Multi-select"}
                  </span>
                )}
              </div>

              <div className="space-y-1.5" role={q.multiSelect ? "group" : "radiogroup"} aria-label={q.question}>
                {q.options.map((opt, oIdx) => {
                  const active = picked.includes(opt);
                  const { label, isRecommended } = parseOptionDisplay(opt, oIdx === q.recommendedIndex);
                  return (
                    <button
                      key={`${q.id}-${oIdx}`}
                      ref={(el) => {
                        rowRefs.current[q.id][oIdx] = el;
                      }}
                      type="button"
                      role={q.multiSelect ? "checkbox" : "radio"}
                      aria-checked={active}
                      disabled={busy}
                      onClick={() => toggleOption(q.id, opt, Boolean(q.multiSelect))}
                      onKeyDown={(e) => handleOptionRowKeyDown(e, q, oIdx, false)}
                      className="w-full flex items-start gap-2.5 rounded-xl border px-3 py-2 text-[12px] text-left transition-all cursor-pointer disabled:opacity-60 hover:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                      style={{
                        backgroundColor: active ? "var(--accent-soft)" : "var(--bg-primary)",
                        borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <span
                        className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold"
                        style={{
                          backgroundColor: active ? "var(--accent)" : "transparent",
                          borderColor: active ? "var(--accent)" : "var(--border-strong)",
                          color: active ? "#fff" : "var(--text-muted)",
                        }}
                      >
                        {active ? <Check className="h-2.5 w-2.5" /> : oIdx + 1}
                      </span>
                      <span className="flex-1 leading-snug">
                        <span className="font-medium">{label}</span>
                        {isRecommended && (
                          <span
                            className="ml-2 inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold align-middle"
                            style={{ backgroundColor: "rgba(16,185,129,0.14)", color: "#10b981" }}
                          >
                            <Sparkles className="h-2.5 w-2.5" />
                            <span>{isVi ? "Khuyên dùng" : "Recommended"}</span>
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}

                {q.allowOther !== false && (
                  <div
                    className="flex items-center gap-2.5 rounded-xl border px-3 py-1.5 transition-colors focus-within:border-[var(--accent)]"
                    style={{
                      backgroundColor: otherActive ? "var(--accent-soft)" : "var(--bg-primary)",
                      borderColor: otherActive ? "var(--accent)" : "var(--border-subtle)",
                    }}
                  >
                    <span
                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold"
                      style={{
                        backgroundColor: otherActive ? "var(--accent)" : "transparent",
                        borderColor: otherActive ? "var(--accent)" : "var(--border-strong)",
                        color: otherActive ? "#fff" : "var(--text-muted)",
                      }}
                    >
                      {otherActive ? <Check className="h-2.5 w-2.5" /> : q.options.length + 1}
                    </span>
                    <input
                      ref={(el) => {
                        rowRefs.current[q.id][q.options.length] = el;
                      }}
                      type="text"
                      disabled={busy}
                      value={otherVal}
                      onChange={(e) => handleOtherChange(q.id, e.target.value, Boolean(q.multiSelect))}
                      onKeyDown={(e) => handleOptionRowKeyDown(e, q, q.options.length, true)}
                      placeholder={
                        isVi
                          ? "Ý kiến khác... (nhập trực tiếp rồi Enter)"
                          : "Other... (type your own answer and press Enter)"
                      }
                      className="w-full bg-transparent py-0.5 text-[12px] outline-none"
                      style={{ color: "var(--text-primary)" }}
                    />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {error && (
        <p className="text-[11px]" style={{ color: "var(--danger)" }}>
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          disabled={busy || !hasAnySelection}
          onClick={() => void submit("submit")}
          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[12px] font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-45"
          style={{ backgroundColor: "var(--accent)", color: "#fff" }}
        >
          {busyMode === "submit" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3 w-3" />}
          <span>{isVi ? "Gửi & Tiếp tục" : "Submit & Continue"}</span>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => void submit("proceed")}
          className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)] disabled:opacity-45"
          style={{ borderColor: "var(--border-strong)", color: "var(--text-primary)" }}
          title={
            isVi
              ? "Kết thúc phỏng vấn và để AI tóm tắt + thực thi luôn"
              : "Finish interviewing and let AI summarize & execute now"
          }
        >
          {busyMode === "proceed" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FastForward className="h-3 w-3" />}
          <span>{isVi ? "Đủ rồi — Làm luôn" : "Done — Proceed now"}</span>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => void submit("skip")}
          className="ml-auto inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11.5px] cursor-pointer hover:bg-[var(--bg-secondary)] disabled:opacity-45"
          style={{ color: "var(--text-muted)" }}
        >
          <X className="h-3 w-3" />
          <span>{isVi ? "Bỏ qua" : "Skip"}</span>
        </button>
      </div>
    </div>
  );
});
