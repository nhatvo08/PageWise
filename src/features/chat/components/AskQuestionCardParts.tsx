"use client";

import React from "react";
import { Check, CheckCircle2, Sparkles } from "lucide-react";
import type { AskQuestionAnswers } from "@/core";
import type { ChatAskQuestionPart } from "../types";

const RECOMMENDED_PREFIX_RE = /^\(\s*(?:recommended|khuyên dùng|đề xuất)\s*\)\s*/i;

function parseOptionDisplay(raw: string, isRecommendedByIndex: boolean) {
  const hasPrefix = RECOMMENDED_PREFIX_RE.test(raw);
  return {
    label: hasPrefix ? raw.replace(RECOMMENDED_PREFIX_RE, "").trim() : raw,
    isRecommended: isRecommendedByIndex || hasPrefix,
  };
}

interface AskQuestionAnsweredSummaryProps {
  part: ChatAskQuestionPart;
  status: "answered" | "dismissed";
  answers: AskQuestionAnswers;
  isVi: boolean;
}

export function AskQuestionAnsweredSummary({
  part,
  status,
  answers,
  isVi,
}: AskQuestionAnsweredSummaryProps) {
  return (
    <div
      className="my-2 rounded-2xl border px-3.5 py-2.5 text-xs not-prose space-y-2"
      style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
    >
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex items-center gap-1.5 font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          <CheckCircle2
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: status === "answered" ? "#10b981" : "var(--text-muted)" }}
          />
          <span>{part.prompt.title || (isVi ? "Câu hỏi làm rõ" : "Clarification question")}</span>
        </div>
        <span
          className="rounded-full px-2 py-0.5 text-[10px] font-medium"
          style={{
            backgroundColor:
              status === "answered" ? "rgba(16,185,129,0.14)" : "var(--bg-elevated)",
            color: status === "answered" ? "#10b981" : "var(--text-muted)",
          }}
        >
          {status === "answered"
            ? isVi
              ? "Đã trả lời"
              : "Answered"
            : isVi
              ? "Đã bỏ qua"
              : "Skipped"}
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

interface AskQuestionItemProps {
  q: ChatAskQuestionPart["prompt"]["questions"][number];
  qIdx: number;
  totalQuestions: number;
  picked: string[];
  otherVal: string;
  busy: boolean;
  isVi: boolean;
  setRowRef: (qId: string, rowIdx: number, el: HTMLElement | null) => void;
  onToggleOption: (qId: string, option: string, multi: boolean) => void;
  onOtherChange: (qId: string, value: string, multi: boolean) => void;
  onOptionRowKeyDown: (
    e: React.KeyboardEvent<HTMLElement>,
    q: ChatAskQuestionPart["prompt"]["questions"][number],
    rowIdx: number,
    isOtherInput: boolean
  ) => void;
}

export function AskQuestionItem({
  q,
  qIdx,
  totalQuestions,
  picked,
  otherVal,
  busy,
  isVi,
  setRowRef,
  onToggleOption,
  onOtherChange,
  onOptionRowKeyDown,
}: AskQuestionItemProps) {
  const otherActive = Boolean(otherVal.trim());

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <div
          className="font-semibold text-[13px] leading-snug"
          style={{ color: "var(--text-primary)" }}
        >
          {totalQuestions > 1 ? `${qIdx + 1}. ` : ""}
          {q.question}
        </div>
        {q.multiSelect && (
          <span className="text-[10.5px] shrink-0" style={{ color: "var(--text-muted)" }}>
            {isVi ? "Chọn nhiều" : "Multi-select"}
          </span>
        )}
      </div>

      <div
        className="space-y-1.5"
        role={q.multiSelect ? "group" : "radiogroup"}
        aria-label={q.question}
      >
        {q.options.map((opt, oIdx) => {
          const active = picked.includes(opt);
          const { label, isRecommended } = parseOptionDisplay(opt, oIdx === q.recommendedIndex);
          return (
            <button
              key={`${q.id}-${oIdx}`}
              ref={(el) => setRowRef(q.id, oIdx, el)}
              type="button"
              role={q.multiSelect ? "checkbox" : "radio"}
              aria-checked={active}
              disabled={busy}
              onClick={() => onToggleOption(q.id, opt, Boolean(q.multiSelect))}
              onKeyDown={(e) => onOptionRowKeyDown(e, q, oIdx, false)}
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
              ref={(el) => setRowRef(q.id, q.options.length, el)}
              type="text"
              disabled={busy}
              value={otherVal}
              onChange={(e) => onOtherChange(q.id, e.target.value, Boolean(q.multiSelect))}
              onKeyDown={(e) => onOptionRowKeyDown(e, q, q.options.length, true)}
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
}
