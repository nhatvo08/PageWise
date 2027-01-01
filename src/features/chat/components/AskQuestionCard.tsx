"use client";

import React, { useEffect, useRef, useState } from "react";
import { FastForward, HelpCircle, Loader2, Send, X } from "lucide-react";
import type { AskQuestionAnswers } from "@/core";
import type { ChatAskQuestionPart } from "../types";
import { dispatchHarnessAutoResume, dispatchHarnessStatefulResume } from "../harness-events";
import { AskQuestionAnsweredSummary, AskQuestionItem } from "./AskQuestionCardParts";

export interface AskQuestionCardProps {
  part: ChatAskQuestionPart;
  locale?: "vi" | "en";
}

function AskQuestionCardActions({
  isVi,
  busy,
  busyMode,
  hasAnySelection,
  onSubmit,
}: {
  isVi: boolean;
  busy: boolean;
  busyMode: "submit" | "proceed" | "skip" | null;
  hasAnySelection: boolean;
  onSubmit: (mode: "submit" | "proceed" | "skip") => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      <button
        type="button"
        disabled={busy || !hasAnySelection}
        onClick={() => onSubmit("submit")}
        className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[12px] font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-45"
        style={{ backgroundColor: "var(--accent)", color: "#fff" }}
      >
        {busyMode === "submit" ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Send className="h-3 w-3" />
        )}
        <span>{isVi ? "Gửi & Tiếp tục" : "Submit & Continue"}</span>
      </button>

      <button
        type="button"
        disabled={busy}
        onClick={() => onSubmit("proceed")}
        className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)] disabled:opacity-45"
        style={{ borderColor: "var(--border-strong)", color: "var(--text-primary)" }}
        title={
          isVi
            ? "Kết thúc phỏng vấn và để AI tóm tắt + thực thi luôn"
            : "Finish interviewing and let AI summarize & execute now"
        }
      >
        {busyMode === "proceed" ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <FastForward className="h-3 w-3" />
        )}
        <span>{isVi ? "Đủ rồi — Làm luôn" : "Done — Proceed now"}</span>
      </button>

      <button
        type="button"
        disabled={busy}
        onClick={() => onSubmit("skip")}
        className="ml-auto inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11.5px] cursor-pointer hover:bg-[var(--bg-secondary)] disabled:opacity-45"
        style={{ color: "var(--text-muted)" }}
      >
        <X className="h-3 w-3" />
        <span>{isVi ? "Bỏ qua" : "Skip"}</span>
      </button>
    </div>
  );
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
      <AskQuestionAnsweredSummary
        part={part}
        status={status}
        answers={answers}
        isVi={isVi}
      />
    );
  }

  const setRowRef = (qId: string, rowIdx: number, el: HTMLElement | null) => {
    if (!rowRefs.current[qId]) rowRefs.current[qId] = [];
    rowRefs.current[qId][rowIdx] = el;
  };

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
        {part.prompt.questions.map((q, qIdx) => (
          <AskQuestionItem
            key={q.id}
            q={q}
            qIdx={qIdx}
            totalQuestions={part.prompt.questions.length}
            picked={answers[q.id] ?? []}
            otherVal={otherDrafts[q.id] ?? ""}
            busy={busy}
            isVi={isVi}
            setRowRef={setRowRef}
            onToggleOption={toggleOption}
            onOtherChange={handleOtherChange}
            onOptionRowKeyDown={handleOptionRowKeyDown}
          />
        ))}
      </div>

      {error && (
        <p className="text-[11px]" style={{ color: "var(--danger)" }}>
          {error}
        </p>
      )}

      <AskQuestionCardActions
        isVi={isVi}
        busy={busy}
        busyMode={busyMode}
        hasAnySelection={hasAnySelection}
        onSubmit={(mode) => void submit(mode)}
      />
    </div>
  );
});
