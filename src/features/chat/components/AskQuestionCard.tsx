"use client";

import React, { useState } from "react";
import { Check, CheckCircle2, HelpCircle, Send, X } from "lucide-react";
import type { AskQuestionAnswers } from "@/core";
import type { ChatAskQuestionPart } from "../types";
import { dispatchHarnessAutoResume } from "../harness-events";

export interface AskQuestionCardProps {
  part: ChatAskQuestionPart;
  locale?: "vi" | "en";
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
      if (typeof q.recommendedIndex === "number" && q.options[q.recommendedIndex]) {
        init[q.id] = [q.options[q.recommendedIndex]];
      } else {
        init[q.id] = [];
      }
    }
    return init;
  });
  const [otherDrafts, setOtherDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleOption = (qId: string, option: string, multi: boolean) => {
    if (status !== "pending") return;
    setAnswers((prev) => {
      const cur = prev[qId] ?? [];
      if (!multi) return { ...prev, [qId]: [option] };
      const exists = cur.includes(option);
      return {
        ...prev,
        [qId]: exists ? cur.filter((x) => x !== option) : [...cur, option],
      };
    });
  };

  const buildPayloadAnswers = (): AskQuestionAnswers => {
    const out: AskQuestionAnswers = {};
    for (const q of part.prompt.questions) {
      const picked = [...(answers[q.id] ?? [])];
      const other = (otherDrafts[q.id] ?? "").trim();
      if (other) picked.push(other);
      out[q.id] = picked;
    }
    return out;
  };

  const submit = async (dismissed = false) => {
    if (busy || status !== "pending") return;
    setBusy(true);
    setError(null);
    const finalAnswers = dismissed ? {} : buildPayloadAnswers();
    try {
      const res = await fetch(
        `/api/chat/runs/${encodeURIComponent(part.runId)}/answer`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "question",
            questionId: part.id,
            answers: finalAnswers,
            dismissed,
            streamContinuation: false,
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        checkpoint?: { sessionId?: string };
        autoResumePrompt?: string;
      };
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setAnswers(finalAnswers);
      setStatus(dismissed ? "dismissed" : "answered");
      if (!dismissed && data.autoResumePrompt) {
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
      setBusy(false);
    }
  };

  return (
    <div
      className="my-2.5 rounded-2xl border p-3.5 text-xs not-prose space-y-3"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: status === "pending" ? "var(--accent)" : "var(--border-subtle)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold" style={{ color: "var(--text-primary)" }}>
          <HelpCircle className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
          <span>
            {part.prompt.title ||
              (isVi ? "AI cần làm rõ trước khi tiếp tục" : "Clarification needed to continue")}
          </span>
        </div>
        <span
          className="rounded-full px-2 py-0.5 text-[10px] font-medium"
          style={{
            backgroundColor:
              status === "answered" ? "rgba(16,185,129,0.14)" : "var(--accent-soft)",
            color: status === "answered" ? "#10b981" : "var(--accent)",
          }}
        >
          {status === "answered"
            ? isVi
              ? "Đã trả lời"
              : "Answered"
            : status === "dismissed"
              ? isVi
                ? "Đã bỏ qua"
                : "Dismissed"
              : isVi
                ? "Chờ phản hồi"
                : "Awaiting answer"}
        </span>
      </div>

      <div className="space-y-3">
        {part.prompt.questions.map((q, qIdx) => {
          const picked = answers[q.id] ?? [];
          return (
            <div key={q.id} className="space-y-1.5">
              <div className="font-medium text-[12px]" style={{ color: "var(--text-primary)" }}>
                {part.prompt.questions.length > 1 ? `${qIdx + 1}. ` : ""}
                {q.question}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {q.options.map((opt, oIdx) => {
                  const active = picked.includes(opt);
                  return (
                    <button
                      key={`${q.id}-${oIdx}`}
                      type="button"
                      disabled={status !== "pending"}
                      onClick={() => toggleOption(q.id, opt, Boolean(q.multiSelect))}
                      className="inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11.5px] text-left transition-colors cursor-pointer disabled:cursor-default"
                      style={{
                        backgroundColor: active ? "var(--accent-soft)" : "var(--bg-secondary)",
                        borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                        color: active ? "var(--accent)" : "var(--text-primary)",
                      }}
                    >
                      {active && <Check className="h-3 w-3 shrink-0" />}
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
              {status === "pending" && q.allowOther !== false && (
                <input
                  type="text"
                  value={otherDrafts[q.id] ?? ""}
                  onChange={(e) =>
                    setOtherDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                  }
                  placeholder={
                    isVi ? "Hoặc nhập lựa chọn khác..." : "Or type a custom answer..."
                  }
                  className="w-full rounded-lg border px-2.5 py-1.5 text-[11.5px] outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
              )}
            </div>
          );
        })}
      </div>

      {error && (
        <p className="text-[11px]" style={{ color: "var(--danger)" }}>
          {error}
        </p>
      )}

      {status === "pending" ? (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => void submit(false)}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11.5px] font-semibold cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: "var(--accent)", color: "#fff" }}
          >
            <Send className="h-3 w-3" />
            <span>{isVi ? "Gửi & Tiếp tục" : "Submit & Continue"}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void submit(true)}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11.5px] cursor-pointer disabled:opacity-50"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <X className="h-3 w-3" />
            <span>{isVi ? "Bỏ qua" : "Skip"}</span>
          </button>
        </div>
      ) : status === "answered" ? (
        <div className="flex items-center gap-1.5 text-[11px]" style={{ color: "#10b981" }}>
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>{isVi ? "Đã gửi lựa chọn cho AI tiếp tục." : "Selections submitted to AI."}</span>
        </div>
      ) : null}
    </div>
  );
});
